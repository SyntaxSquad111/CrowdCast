import assert from "node:assert/strict";
import test from "node:test";

import { runBookingCapacityLoadTest } from "../load-test-booking-capacity.mjs";

const guards = {
  allowLoadTest: "true",
  environment: "staging",
  confirmation: "STAGING_ONLY",
  notificationsSafe: "STAGING_NOTIFICATIONS_ISOLATED",
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function slotPayload(bookedCount, capacity = 120) {
  return {
    success: true,
    data: {
      id: 77,
      capacity,
      booked_count: bookedCount,
      status: bookedCount >= capacity ? "full" : bookedCount / capacity >= 0.8 ? "almost_full" : "available",
    },
  };
}

function createMockFetch({ initialBooked = 100, capacity = 120 } = {}) {
  let bookedCount = initialBooked;
  let postCount = 0;
  const visitorEmails = [];

  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    if (options.method === "GET" && url.pathname === "/api/slots/77") {
      return jsonResponse(slotPayload(bookedCount, capacity));
    }

    if (options.method === "POST" && url.pathname === "/api/visitors") {
      postCount += 1;
      const body = JSON.parse(options.body);
      assert.equal(body.slot_id, 77);
      assert.equal(body.visitor_count, 1);
      assert.match(body.email, /@example\.invalid$/);
      visitorEmails.push(body.email);
      // Simulate an asynchronously scheduled request arrival before the database lock.
      await new Promise((resolve) => setTimeout(resolve, Math.floor(Math.random() * 3)));
      if (bookedCount >= capacity) {
        return jsonResponse({ success: false, message: "capacity conflict" }, 409);
      }
      bookedCount += 1;
      return jsonResponse({ success: true }, 201);
    }

    throw new Error("Unexpected URL or method in test double.");
  };

  return {
    fetchImpl,
    stats: () => ({ bookedCount, postCount, visitorEmails }),
  };
}

test("passes only when 20 of 100 simultaneous requests fill the 20 available seats", async () => {
  const mock = createMockFetch();
  const logs = [];

  const report = await runBookingCapacityLoadTest({
    ...guards,
    apiUrl: "https://crowdcast-staging.example.test",
    slotId: 77,
    fetchImpl: mock.fetchImpl,
    log: (entry) => logs.push(entry),
  });

  assert.equal(report.ok, true);
  assert.equal(report.results.accepted_201, 20);
  assert.equal(report.results.capacity_conflict_409, 80);
  assert.equal(report.results.transport_errors, 0);
  assert.deepEqual(report.results.unexpected_status_counts, {});
  assert.equal(report.preflight.seats_remaining, 20);
  assert.equal(report.postflight.booked_count, 120);
  assert.equal(report.postflight.booked_delta, 20);
  assert.equal(report.postflight.invariant_holds, true);
  assert.equal(mock.stats().postCount, 100);
  assert.equal(new Set(mock.stats().visitorEmails).size, 100);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].ok, true);
  assert.equal("body" in logs[0], false);
});

test("refuses before sending POSTs unless the slot has exactly 20 seats remaining", async () => {
  const mock = createMockFetch({ initialBooked: 90 });
  await assert.rejects(
    runBookingCapacityLoadTest({
      ...guards,
      apiUrl: "https://crowdcast-staging.example.test",
      slotId: 77,
      fetchImpl: mock.fetchImpl,
      log: () => {},
    }),
    (error) => error.code === "SLOT_NOT_PREPARED",
  );
  assert.equal(mock.stats().postCount, 0);
});

test("requires explicit staging and notification-isolation guards before any requests", async () => {
  let calls = 0;
  await assert.rejects(
    runBookingCapacityLoadTest({
      apiUrl: "https://crowdcast-staging.example.test",
      slotId: 77,
      fetchImpl: async () => {
        calls += 1;
        return jsonResponse(slotPayload(100));
      },
      log: () => {},
    }),
    (error) => error.code === "LOAD_TEST_NOT_ARMED",
  );
  await assert.rejects(
    runBookingCapacityLoadTest({
      ...guards,
      notificationsSafe: "",
      apiUrl: "https://crowdcast-staging.example.test",
      slotId: 77,
      fetchImpl: async () => {
        calls += 1;
        return jsonResponse(slotPayload(100));
      },
      log: () => {},
    }),
    (error) => error.code === "NOTIFICATION_ISOLATION_REQUIRED",
  );
  assert.equal(calls, 0);
});

test("refuses non-HTTPS or credential-bearing API URLs", async () => {
  await assert.rejects(
    runBookingCapacityLoadTest({
      ...guards,
      apiUrl: "http://crowdcast-staging.example.test",
      slotId: 77,
      fetchImpl: async () => jsonResponse(slotPayload(100)),
      log: () => {},
    }),
    (error) => error.code === "INVALID_API_URL",
  );
  await assert.rejects(
    runBookingCapacityLoadTest({
      ...guards,
      apiUrl: "https://user:password@crowdcast-staging.example.test",
      slotId: 77,
      fetchImpl: async () => jsonResponse(slotPayload(100)),
      log: () => {},
    }),
    (error) => error.code === "INVALID_API_URL",
  );
});
