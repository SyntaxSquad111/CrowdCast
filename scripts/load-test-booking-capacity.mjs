#!/usr/bin/env node
/**
 * Controlled HTTP capacity test for a disposable staging slot only.
 * This creates up to 20 bookings and 100 visitor records; it never cleans them up.
 */
import process from "node:process";
import { randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REQUEST_COUNT = 100;
const EXPECTED_REMAINING_SEATS = 20;
const DEFAULT_TIMEOUT_MS = 30_000;

function safeError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

function requireGuards({
  allowLoadTest,
  environment,
  confirmation,
  notificationsSafe,
}) {
  if (allowLoadTest !== "true") {
    throw safeError("LOAD_TEST_NOT_ARMED", "Set CROWDCAST_ALLOW_BOOKING_LOAD_TEST=true to arm the test.");
  }
  if (environment !== "staging") {
    throw safeError("STAGING_ONLY", "This runner is restricted to CROWDCAST_LOAD_TEST_ENVIRONMENT=staging.");
  }
  if (confirmation !== "STAGING_ONLY") {
    throw safeError("CONFIRMATION_REQUIRED", "Set CROWDCAST_LOAD_TEST_CONFIRM=STAGING_ONLY to confirm the target.");
  }
  if (notificationsSafe !== "STAGING_NOTIFICATIONS_ISOLATED") {
    throw safeError(
      "NOTIFICATION_ISOLATION_REQUIRED",
      "Use an isolated staging database and disabled/test-mode notification delivery, then set CROWDCAST_LOAD_TEST_NOTIFICATIONS_SAFE=STAGING_NOTIFICATIONS_ISOLATED.",
    );
  }
}

function parseBaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw safeError("INVALID_API_URL", "CROWDCAST_API_URL must be an absolute HTTPS URL.");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw safeError("INVALID_API_URL", "CROWDCAST_API_URL must be HTTPS and must not contain credentials.");
  }
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

function endpoint(baseUrl, path) {
  return new URL(path.replace(/^\//, ""), `${baseUrl}/`).toString();
}

function parseSlotPayload(payload, expectedSlotId) {
  const slot = payload && typeof payload === "object" ? payload.data : null;
  if (
    payload?.success !== true ||
    !slot ||
    Number(slot.id) !== expectedSlotId ||
    !Number.isInteger(Number(slot.capacity)) ||
    !Number.isInteger(Number(slot.booked_count)) ||
    Number(slot.capacity) <= 0 ||
    Number(slot.booked_count) < 0
  ) {
    throw safeError("INVALID_SLOT_RESPONSE", "Slot endpoint response did not match the expected contract.");
  }
  return {
    id: Number(slot.id),
    capacity: Number(slot.capacity),
    booked_count: Number(slot.booked_count),
    status: typeof slot.status === "string" ? slot.status : "unknown",
  };
}

async function getSlot({ fetchImpl, url, slotId, timeoutMs }) {
  let response;
  try {
    response = await fetchImpl(url, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw safeError("SLOT_REQUEST_FAILED", "Unable to reach the staging slot endpoint; raw network details were omitted.");
  }
  if (!response.ok) {
    await response.arrayBuffer().catch(() => {});
    throw safeError("SLOT_HTTP_FAILED", `The staging slot endpoint returned HTTP ${response.status}.`);
  }
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw safeError("INVALID_SLOT_RESPONSE", "Slot endpoint returned invalid JSON.");
  }
  return parseSlotPayload(payload, slotId);
}

function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(fraction * sorted.length) - 1);
  return Math.round(sorted[index] * 100) / 100;
}

/**
 * Sends the request burst only after strict guards and a fresh slot preflight.
 * No credentials, request bodies, email addresses, or raw exceptions are logged.
 */
export async function runBookingCapacityLoadTest({
  apiUrl,
  slotId,
  fetchImpl = fetch,
  allowLoadTest = process.env.CROWDCAST_ALLOW_BOOKING_LOAD_TEST,
  environment = process.env.CROWDCAST_LOAD_TEST_ENVIRONMENT,
  confirmation = process.env.CROWDCAST_LOAD_TEST_CONFIRM,
  notificationsSafe = process.env.CROWDCAST_LOAD_TEST_NOTIFICATIONS_SAFE,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  log = (record) => console.log(JSON.stringify(record)),
} = {}) {
  requireGuards({ allowLoadTest, environment, confirmation, notificationsSafe });

  const parsedSlotId = Number(slotId);
  if (!Number.isSafeInteger(parsedSlotId) || parsedSlotId <= 0) {
    throw safeError("INVALID_SLOT_ID", "CROWDCAST_TEST_SLOT_ID must be a positive integer.");
  }
  const baseUrl = parseBaseUrl(apiUrl);
  const runId = randomUUID();
  const before = await getSlot({
    fetchImpl,
    url: endpoint(baseUrl, `api/slots/${parsedSlotId}`),
    slotId: parsedSlotId,
    timeoutMs,
  });

  const remaining = before.capacity - before.booked_count;
  if (before.status === "closed" || remaining !== EXPECTED_REMAINING_SEATS) {
    throw safeError(
      "SLOT_NOT_PREPARED",
      `Refusing to send requests: staging slot must be open with exactly ${EXPECTED_REMAINING_SEATS} seats remaining.`,
    );
  }

  const startedAt = new Date().toISOString();
  const timings = [];
  const results = await Promise.all(
    Array.from({ length: REQUEST_COUNT }, async (_, index) => {
      const requestStarted = performance.now();
      try {
        const response = await fetchImpl(endpoint(baseUrl, "api/visitors"), {
          method: "POST",
          headers: {
            accept: "application/json",
            "content-type": "application/json",
          },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify({
            full_name: `CrowdCast Staging Load Test ${String(index + 1).padStart(3, "0")}`,
            email: `crowdcast-load-${runId}-${index + 1}@example.invalid`,
            mobile: "9123456789",
            age_group: "adult",
            city: "Staging Load Test",
            slot_id: parsedSlotId,
            visitor_count: 1,
          }),
        });
        // Consume but never print the response body; it may contain visitor information.
        await response.arrayBuffer();
        const elapsedMs = performance.now() - requestStarted;
        timings.push(elapsedMs);
        return { status: response.status };
      } catch (error) {
        timings.push(performance.now() - requestStarted);
        return { status: null, errorType: error instanceof Error ? error.name : "UnknownError" };
      }
    }),
  );

  const after = await getSlot({
    fetchImpl,
    url: endpoint(baseUrl, `api/slots/${parsedSlotId}`),
    slotId: parsedSlotId,
    timeoutMs,
  });

  const accepted = results.filter((result) => result.status === 201).length;
  const conflicts = results.filter((result) => result.status === 409).length;
  const transportErrors = results.filter((result) => result.status === null).length;
  const unexpectedStatusCounts = {};
  for (const result of results) {
    if (result.status !== null && result.status !== 201 && result.status !== 409) {
      unexpectedStatusCounts[result.status] = (unexpectedStatusCounts[result.status] || 0) + 1;
    }
  }

  const bookedDelta = after.booked_count - before.booked_count;
  const ok =
    accepted === EXPECTED_REMAINING_SEATS &&
    conflicts === REQUEST_COUNT - EXPECTED_REMAINING_SEATS &&
    transportErrors === 0 &&
    Object.keys(unexpectedStatusCounts).length === 0 &&
    after.booked_count <= after.capacity &&
    after.booked_count === after.capacity &&
    bookedDelta === accepted;

  const report = {
    service: "crowdcast-booking-capacity-load-test",
    run_id: runId,
    started_at: startedAt,
    environment: "staging",
    slot_id: parsedSlotId,
    request_count: REQUEST_COUNT,
    preflight: {
      capacity: before.capacity,
      booked_count: before.booked_count,
      seats_remaining: remaining,
    },
    results: {
      accepted_201: accepted,
      capacity_conflict_409: conflicts,
      transport_errors: transportErrors,
      unexpected_status_counts: unexpectedStatusCounts,
    },
    postflight: {
      capacity: after.capacity,
      booked_count: after.booked_count,
      booked_delta: bookedDelta,
      invariant_holds: after.booked_count <= after.capacity && bookedDelta === accepted,
    },
    latency_ms: {
      p50: percentile(timings, 0.5),
      p95: percentile(timings, 0.95),
      p99: percentile(timings, 0.99),
      max: timings.length ? Math.round(Math.max(...timings) * 100) / 100 : null,
    },
    cleanup_hint: `Remove records created by email prefix crowdcast-load-${runId}- from the isolated staging database after reviewing this run.`,
    ok,
  };
  log(report);
  return report;
}

async function main() {
  try {
    const report = await runBookingCapacityLoadTest({
      apiUrl: process.env.CROWDCAST_API_URL,
      slotId: process.env.CROWDCAST_TEST_SLOT_ID,
    });
    if (!report.ok) process.exitCode = 1;
  } catch (error) {
    console.error(JSON.stringify({
      service: "crowdcast-booking-capacity-load-test",
      ok: false,
      error_code: error?.code || "LOAD_TEST_FAILED",
      message: error instanceof Error ? error.message : "Load test failed.",
    }));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
