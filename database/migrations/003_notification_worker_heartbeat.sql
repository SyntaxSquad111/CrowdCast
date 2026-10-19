-- Persist notification worker status so the API can monitor a separate worker process.
CREATE TABLE IF NOT EXISTS notification_worker_heartbeat (
  worker_name             VARCHAR(80) PRIMARY KEY,
  status                  VARCHAR(20) NOT NULL
                            CHECK (status IN ('running', 'degraded', 'stopping', 'stopped')),
  process_id              INTEGER,
  started_at              TIMESTAMPTZ,
  stopped_at              TIMESTAMPTZ,
  heartbeat_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_run_at             TIMESTAMPTZ,
  last_run_status         VARCHAR(20)
                            CHECK (last_run_status IN ('success', 'error')),
  last_run_duration_ms    INTEGER CHECK (last_run_duration_ms >= 0),
  last_run_processed      INTEGER NOT NULL DEFAULT 0 CHECK (last_run_processed >= 0),
  last_run_summary        JSONB NOT NULL DEFAULT '{}'::JSONB,
  consecutive_failures    INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  total_runs              BIGINT NOT NULL DEFAULT 0 CHECK (total_runs >= 0),
  total_processed         BIGINT NOT NULL DEFAULT 0 CHECK (total_processed >= 0),
  total_sent              BIGINT NOT NULL DEFAULT 0 CHECK (total_sent >= 0),
  total_queued            BIGINT NOT NULL DEFAULT 0 CHECK (total_queued >= 0),
  total_failed            BIGINT NOT NULL DEFAULT 0 CHECK (total_failed >= 0),
  total_skipped           BIGINT NOT NULL DEFAULT 0 CHECK (total_skipped >= 0),
  interval_ms             INTEGER CHECK (interval_ms > 0),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
