'use strict';

const {
  startNotificationWorker,
} = require('../src/workers/notificationWorker');

async function flushMicrotasks() {
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve();
  }
}

describe('Notification worker lifecycle', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    process.env.NODE_ENV = 'development';
    jest.useFakeTimers();
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    jest.useRealTimers();
  });

  test('does not overlap runs when a batch takes longer than the interval', async () => {
    let releaseFirstRun;
    let calls = 0;

    const firstRun = new Promise((resolve) => {
      releaseFirstRun = resolve;
    });

    const runOnce = jest.fn()
      .mockImplementationOnce(() => {
        calls += 1;
        return firstRun;
      })
      .mockImplementation(() => {
        calls += 1;
        return Promise.resolve([]);
      });

    const logger = { log: jest.fn(), error: jest.fn() };
    const worker = startNotificationWorker({
      intervalMs: 1000,
      runOnce,
      logger,
      unrefTimer: false,
    });

    await flushMicrotasks();
    expect(runOnce).toHaveBeenCalledTimes(1);
    expect(calls).toBe(1);

    jest.advanceTimersByTime(5000);
    await flushMicrotasks();

    expect(runOnce).toHaveBeenCalledTimes(1);
    expect(calls).toBe(1);

    releaseFirstRun([]);

    await worker.stop();
    expect(logger.log).toHaveBeenCalledWith('[NotificationWorker] Stopped.');

    jest.advanceTimersByTime(1000);
    expect(runOnce).toHaveBeenCalledTimes(1);
  });

  test('waits for the active batch before stopping', async () => {
    let releaseRun;

    const activeRun = new Promise((resolve) => {
      releaseRun = resolve;
    });

    const runOnce = jest.fn().mockReturnValue(activeRun);
    const logger = { log: jest.fn(), error: jest.fn() };

    const worker = startNotificationWorker({
      intervalMs: 1000,
      runOnce,
      logger,
      unrefTimer: false,
    });

    await flushMicrotasks();

    let stopped = false;
    const stopPromise = worker.stop().then(() => {
      stopped = true;
    });

    await Promise.resolve();
    expect(stopped).toBe(false);

    releaseRun([]);
    await stopPromise;

    expect(stopped).toBe(true);
    expect(logger.log).toHaveBeenCalledWith('[NotificationWorker] Stopped.');
  });

  test('logs run failures without terminating the worker', async () => {
    const logger = { log: jest.fn(), error: jest.fn() };
    const runOnce = jest.fn()
      .mockRejectedValueOnce(new Error('temporary database failure'))
      .mockResolvedValueOnce([]);

    const worker = startNotificationWorker({
      intervalMs: 1000,
      runOnce,
      logger,
      unrefTimer: false,
    });

    await flushMicrotasks();

    expect(logger.error).toHaveBeenCalledWith(
      '[NotificationWorker] Run failed:',
      'temporary database failure'
    );

    jest.advanceTimersByTime(1000);
    await flushMicrotasks();

    expect(runOnce).toHaveBeenCalledTimes(2);

    await worker.stop();
  });
});
