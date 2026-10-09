'use strict';

const state = {
  status: 'stopped',
  startedAt: null,
  stoppedAt: null,
  lastRunAt: null,
  lastRunStatus: null,
  lastRunDurationMs: null,
  lastRunProcessed: 0,
  lastRunSummary: {},
  lastError: null,
  consecutiveFailures: 0,
  totalRuns: 0,
  totalProcessed: 0,
  totalSent: 0,
  totalQueued: 0,
  totalFailed: 0,
  totalSkipped: 0,
  processId: process.pid,
  intervalMs: null,
};

function resetNotificationWorkerMetrics() {
  state.status = 'stopped';
  state.startedAt = null;
  state.stoppedAt = null;
  state.lastRunAt = null;
  state.lastRunStatus = null;
  state.lastRunDurationMs = null;
  state.lastRunProcessed = 0;
  state.lastRunSummary = {};
  state.lastError = null;
  state.consecutiveFailures = 0;
  state.totalRuns = 0;
  state.totalProcessed = 0;
  state.totalSent = 0;
  state.totalQueued = 0;
  state.totalFailed = 0;
  state.totalSkipped = 0;
  state.processId = process.pid;
  state.intervalMs = null;
}

function markWorkerStarted(intervalMs) {
  state.status = 'running';
  state.startedAt = new Date().toISOString();
  state.stoppedAt = null;
  state.lastError = null;
  state.processId = process.pid;
  state.intervalMs = intervalMs;
}

function markWorkerStopping() {
  state.status = 'stopping';
}

function markWorkerStopped() {
  state.status = 'stopped';
  state.stoppedAt = new Date().toISOString();
}

function recordRunStarted() {
  state.status = 'running';
}

function recordRunCompleted(results, durationMs) {
  const summary = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] || 0) + 1;
    return acc;
  }, {});

  state.status = 'running';
  state.lastRunAt = new Date().toISOString();
  state.lastRunStatus = 'success';
  state.lastRunDurationMs = durationMs;
  state.lastRunProcessed = results.length;
  state.lastRunSummary = summary;
  state.lastError = null;
  state.consecutiveFailures = 0;
  state.totalRuns += 1;
  state.totalProcessed += results.length;
  state.totalSent += summary.sent || 0;
  state.totalQueued += summary.queued || 0;
  state.totalFailed += summary.failed || 0;
  state.totalSkipped += summary.skipped || 0;
}

function recordRunFailed(error, durationMs) {
  state.status = 'degraded';
  state.lastRunAt = new Date().toISOString();
  state.lastRunStatus = 'error';
  state.lastRunDurationMs = durationMs;
  state.lastRunProcessed = 0;
  state.lastRunSummary = {};
  state.lastError = error?.message || String(error);
  state.consecutiveFailures += 1;
  state.totalRuns += 1;
}

function getNotificationWorkerMetrics() {
  return {
    ...state,
    lastRunSummary: { ...state.lastRunSummary },
  };
}

module.exports = {
  getNotificationWorkerMetrics,
  markWorkerStarted,
  markWorkerStopping,
  markWorkerStopped,
  recordRunStarted,
  recordRunCompleted,
  recordRunFailed,
  resetNotificationWorkerMetrics,
};
