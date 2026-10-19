#!/usr/bin/env node
/**
 * Post-deployment smoke test for the four-service CrowdCast Render setup.
 *
 * Required environment variables:
 *   CROWDCAST_API_URL  - base URL of crowdcast-api
 *   CROWDCAST_ML_URL   - base URL of crowdcast-ml
 *
 * Exit codes:
 *   0 - API liveness/readiness and ML liveness pass; a trained model is available.
 *   1 - Configuration, transport, HTTP, or response-contract check failed.
 *   2 - Services are reachable, but ML has no trained model yet.
 */

import process from "node:process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const DEFAULT_TIMEOUT_MS = 30_000;

function baseUrl(value, name) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute HTTP(S) URL.`);
  }

  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(`${name} must be an HTTP(S) URL without embedded credentials.`);
  }

  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\\/+$/, "");
}

function endpoint(base, path) {
  return new URL(path.replace(/^\\//, ""), `${base}/`).toString();
}

function emit(log, record) {
  log(JSON.stringify(record));
}

/**
 * Checks service endpoints without logging raw request errors, which may contain URLs
 * or infrastructure details. A degraded ML service is distinct from a failed service.
 */
export async function runSmokeTest({
  apiUrl,
  mlUrl,
  fetchImpl = fetch,
  log = (line) => console.log(line),
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const apiBase = baseUrl(apiUrl, "CROWDCAST_API_URL");
  const mlBase = baseUrl(mlUrl, "CROWDCAST_ML_URL");
  const state = { infrastructureFailed: false, modelReady: false, checks: [] };

  const record = (entry) => {
    state.checks.push(entry);
    emit(log, { service: "crowdcast-smoke-test", ...entry });
  };

  async function checkHttp(name, url) {
    try {
      const response = await fetchImpl(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        state.infrastructureFailed = true;
        record({ check: name, status: "fail", http_status: response.status });
      } else {
        record({ check: name, status: "pass", http_status: response.status });
      }
      return response;
    } catch (error) {
      state.infrastructureFailed = true;
      record({
        check: name,
        status: "fail",
        error_type: error instanceof Error ? error.name : "UnknownError",
        detail: "Request failed or timed out; raw error details were omitted.",
      });
      return null;
    }
  }

  await checkHttp("api-liveness", endpoint(apiBase, "api/health"));
  await checkHttp("api-database-readiness", endpoint(apiBase, "api/ready"));

  const mlResponse = await checkHttp("ml-liveness", endpoint(mlBase, "health"));
  if (mlResponse?.ok) {
    let health;
    try {
      health = await mlResponse.json();
    } catch {
      health = null;
    }

    const validHealth =
      health !== null &&
      typeof health === "object" &&
      typeof health.model_loaded === "boolean" &&
      typeof health.model_status === "string" &&
      (health.status === "ok" || health.status === "degraded") &&
      health.model_loaded === (health.model_status === "ready") &&
      health.status === (health.model_loaded ? "ok" : "degraded");

    if (!validHealth) {
      state.infrastructureFailed = true;
      record({
        check: "ml-model-status",
        status: "fail",
        detail: "ML health response did not match the expected contract.",
      });
    } else {
      state.modelReady = health.model_loaded;
      record({
        check: "ml-model-status",
        status: state.modelReady ? "pass" : "degraded",
        model_loaded: health.model_loaded,
        model_status: health.model_status,
        detail: state.modelReady
          ? "ML service reports a trained model."
          : "ML is live, but predictions are unavailable until a trained model exists.",
      });
    }
  }

  const exitCode = state.infrastructureFailed ? 1 : state.modelReady ? 0 : 2;
  record({
    check: "summary",
    status: exitCode === 0 ? "pass" : exitCode === 1 ? "fail" : "degraded",
    exit_code: exitCode,
  });
  return { ...state, exitCode };
}

async function main() {
  const apiUrl = process.env.CROWDCAST_API_URL;
  const mlUrl = process.env.CROWDCAST_ML_URL;
  if (!apiUrl || !mlUrl) {
    emit(console.log, {
      service: "crowdcast-smoke-test",
      check: "configuration",
      status: "fail",
      detail: "Set both CROWDCAST_API_URL and CROWDCAST_ML_URL to the deployed service base URLs.",
    });
    process.exitCode = 1;
    return;
  }

  try {
    const result = await runSmokeTest({ apiUrl, mlUrl });
    process.exitCode = result.exitCode;
  } catch {
    emit(console.log, {
      service: "crowdcast-smoke-test",
      check: "configuration",
      status: "fail",
      detail: "Provide valid absolute HTTP(S) base URLs without embedded credentials.",
    });
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
