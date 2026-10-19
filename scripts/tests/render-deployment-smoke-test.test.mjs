import assert from "node:assert/strict";
import test from "node:test";

import { runSmokeTest } from "../render-deployment-smoke-test.mjs";

const apiUrl = "https://crowdcast-api.example.test";
const mlUrl = "https://crowdcast-ml.example.test";

function response(status, body = undefined) {
  return new Response(body === undefined ? "" : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetch({ apiHealth = 200, apiReady = 200, mlHealth = 200, mlBody } = {}) {
  return async (input) => {
    const path = new URL(input).pathname;
    if (path === "/api/health") return response(apiHealth);
    if (path === "/api/ready") return response(apiReady);
    if (path === "/health") return response(mlHealth, mlBody);
    throw new Error("Unexpected URL");
  };
}

const readyModel = {
  status: "ok",
  model_loaded: true,
  model_status: "ready",
};
const degradedModel = {
  status: "degraded",
  model_loaded: false,
  model_status: "waiting_for_database_or_observed_attendance",
};

test("returns 0 when API, database readiness, and ML model are ready", async () => {
  const output = [];
  const result = await runSmokeTest({
    apiUrl,
    mlUrl,
    fetchImpl: mockFetch({ mlBody: readyModel }),
    log: (line) => output.push(JSON.parse(line)),
  });

  assert.equal(result.exitCode, 0);
  assert.equal(result.infrastructureFailed, false);
  assert.equal(result.modelReady, true);
  assert.equal(output.at(-1).check, "summary");
  assert.equal(output.at(-1).status, "pass");
});

test("returns 2 when services respond but the ML model is not ready", async () => {
  const output = [];
  const result = await runSmokeTest({
    apiUrl,
    mlUrl,
    fetchImpl: mockFetch({ mlBody: degradedModel }),
    log: (line) => output.push(JSON.parse(line)),
  });

  assert.equal(result.exitCode, 2);
  assert.equal(result.infrastructureFailed, false);
  assert.equal(result.modelReady, false);
  assert.ok(output.some((entry) => entry.check === "ml-model-status" && entry.status === "degraded"));
});

test("returns 1 when the API database readiness check fails", async () => {
  const result = await runSmokeTest({
    apiUrl,
    mlUrl,
    fetchImpl: mockFetch({ apiReady: 503, mlBody: readyModel }),
    log: () => {},
  });

  assert.equal(result.exitCode, 1);
  assert.equal(result.infrastructureFailed, true);
});

test("returns 1 for an invalid ML health response contract", async () => {
  const result = await runSmokeTest({
    apiUrl,
    mlUrl,
    fetchImpl: mockFetch({ mlBody: { status: "ok" } }),
    log: () => {},
  });

  assert.equal(result.exitCode, 1);
});

test("does not write raw network errors that may include connection secrets", async () => {
  const secretLikeMessage = "postgresql://user:secret@db.example.test/crowdcast";
  const output = [];
  const result = await runSmokeTest({
    apiUrl,
    mlUrl,
    fetchImpl: async () => {
      throw new Error(secretLikeMessage);
    },
    log: (line) => output.push(line),
  });

  assert.equal(result.exitCode, 1);
  assert.ok(!output.join("\n").includes(secretLikeMessage));
  assert.ok(output.some((line) => line.includes('"error_type":"Error"')));
});

test("rejects non-HTTP or credential-bearing base URLs", async () => {
  await assert.rejects(
    runSmokeTest({ apiUrl: "ftp://invalid.example.test", mlUrl, fetchImpl: mockFetch(), log: () => {} }),
    /CROWDCAST_API_URL must be an HTTP\(S\) URL/,
  );
  await assert.rejects(
    runSmokeTest({ apiUrl: "https://user:password@example.test", mlUrl, fetchImpl: mockFetch(), log: () => {} }),
    /without embedded credentials/,
  );
});
