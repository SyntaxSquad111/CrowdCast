# CrowdCast real-world pilot readiness checklist

**Status: not production-pilot approved yet.** Repository automation, application hardening, and CI checks are in place, but this checklist intentionally distinguishes code readiness from live-account and operations work. Do not mark an item done until its evidence is attached to the pilot record.

## 1. Hosting and environment

- [ ] Create the four services from `render.yaml`: `crowdcast-client`, `crowdcast-api`, `crowdcast-ml`, and `crowdcast-notification-worker`.
- [ ] Confirm each service is on the intended branch/commit and capture its deployment ID and public/internal URL.
- [ ] Choose whether the pilot requires always-on/non-free web services and database capacity after confirming pilot size and budget. Do not assume free-tier sleeping/cold-start behavior is acceptable for a visitor-facing event.
- [ ] Configure service-specific secrets in Render, not Git: `DATABASE_URL`, `CLERK_SECRET_KEY`, `ARCJET_KEY`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and the linked `ML_API_KEY`. Verify the ML service and API use the same key.
- [ ] Verify the database is a dedicated, supported deployment for the pilot; do not point a destructive load test at the live database.
- [ ] Confirm migration startup applies all pending migrations and a second migration run remains idempotent.
- [ ] Confirm client Clerk publishable key, API CORS origin, and all external URL references match the actual deployment URLs.

## 2. Health checks and deploy validation

Run this after the API and ML service have URLs:

PowerShell, from the repository root:

```powershell
$env:CROWDCAST_API_URL = "https://<your-api-service>.onrender.com"
$env:CROWDCAST_ML_URL = "https://<your-ml-service>.onrender.com"
node scripts/render-deployment-smoke-test.mjs
```

Interpretation:

- Exit `0`: API liveness, database readiness, and ML liveness passed, and a model artifact is available.
- Exit `2`: the service endpoints respond, but ML is degraded and predictions are not ready. Treat this as acceptable only if the pilot does not depend on ML forecasts and the UI does not present predictions as available.
- Exit `1`: one or more service/configuration/response checks failed; do not start the pilot.

- [ ] Save the smoke-test JSON output with the deployment SHA and timestamp.
- [ ] Verify a deliberate staging database outage makes `/api/ready` fail without exposing connection credentials, then verify recovery.
- [ ] If ML remains degraded, confirm `/peak-periods` returns an explicit unavailable state rather than unvalidated peak predictions.

## 3. Database backups and recovery

These steps require action in the actual database provider account; the repository does not currently provision or verify a backup schedule.

- [ ] Select a backup/snapshot mechanism supported by the chosen database plan. Set a retention period and define the recovery point objective (RPO) and recovery time objective (RTO) for the pilot.
- [ ] Confirm automated backups/snapshots are enabled and identify the person responsible for monitoring failures.
- [ ] Restore a recent backup to a separate staging database. Never test restoration by overwriting the production database.
- [ ] Verify restored schema, migration history, slot/booking counts, notification outbox state, and a booking/entry/exit flow.
- [ ] Record backup timestamp, restore duration, row-count checks, issues found, and approver.

**Gate:** a configured backup without a successful restore rehearsal is not verified recovery.

## 4. Monitoring, alert delivery, and incident response

The API has `/api/health` for liveness and `/api/ready` for PostgreSQL readiness. ML exposes `/health`. The admin notification health API exposes worker heartbeat/failure/backlog conditions. Structured JSON logs and request IDs are implemented, but external log aggregation, error tracking, outbound alert delivery, and database-specific alerting still require configuration.

- [ ] Configure the hosting platform's deployment/runtime alerts and database availability/connection alerts.
- [ ] Route server errors and notification-worker alerts to a monitored destination. Verify an alert actually arrives; dashboard visibility alone is not delivery.
- [ ] Configure centralized log retention and access controls. Confirm logs do not include API keys, secure management tokens, full visitor contact details, or database URLs.
- [ ] Run a safe staging failure drill: stop the notification worker or disable its DB connection briefly, verify the stale heartbeat/backlog condition is visible, restore it, and document recovery.
- [ ] Write down who owns incidents, how the pilot is paused, how bookings are reconciled, and how an outage is communicated to visitors.

## 5. Email production readiness

Provider testing is not equivalent to production deliverability. Production sender identity is still a prerequisite.

- [ ] Verify an organizational sending domain/address in Resend and configure DNS/domain verification as required by the provider.
- [ ] Set the verified `RESEND_FROM_EMAIL` and production `RESEND_API_KEY` in both the API and dedicated worker environments.
- [ ] Confirm sender identity and provider authorization in the correct environment; keep production keys out of Git and CI logs.
- [ ] Send and observe each flow: booking confirmation, cancellation, rescheduling, and secure booking-management link.
- [ ] Verify provider status/message IDs persist and failures appear in the admin queue/health view; verify retry/requeue does not duplicate a booking action.
- [ ] Test that management links expire and that cancellation/rescheduling invalidates older links. Check logs and email templates for accidental sensitive data.

**Gate:** do not invite real visitors until the sender is verified and all four user-facing email flows have been received by designated testers.

## 6. Capacity and performance test

### Automated database regression

GitHub Actions now includes a PostgreSQL-backed test that reserves 100 of 120 seats, dispatches 100 concurrent one-seat booking service calls, and verifies exactly 20 succeed, 80 are rejected for capacity, and the stored booking sum matches `slots.booked_count`. This is a deterministic regression test in CI; it is not a production load test.

### Guarded HTTP test on staging only

The HTTP runner makes 100 concurrent requests to `POST /api/visitors`. It requires an HTTPS URL, four explicit opt-in guards, and a slot with exactly 20 available seats. It creates up to 20 bookings plus visitor rows for failed requests and does not clean up automatically.

**Do not run this against production or a shared pilot slot.** Use an isolated staging database and keep the notification worker stopped or in provider test mode for this exercise so it cannot attempt to deliver messages for `.invalid` addresses. Configure staging rate limits deliberately; do not bypass production protections.

PowerShell, from the repository root:

```powershell
$env:CROWDCAST_API_URL = "https://<staging-api-service>.onrender.com"
$env:CROWDCAST_TEST_SLOT_ID = "<disposable-slot-id>"
$env:CROWDCAST_LOAD_TEST_ENVIRONMENT = "staging"
$env:CROWDCAST_ALLOW_BOOKING_LOAD_TEST = "true"
$env:CROWDCAST_LOAD_TEST_CONFIRM = "STAGING_ONLY"
$env:CROWDCAST_LOAD_TEST_NOTIFICATIONS_SAFE = "STAGING_NOTIFICATIONS_ISOLATED"
node scripts/load-test-booking-capacity.mjs
```

Prepare a disposable slot whose `capacity - booked_count = 20`. The runner refuses to start the POST burst unless that exact precondition is observed. It reports counts, latency percentiles, and a unique run ID without logging visitor records or response bodies. An HTTP result of `429` (rate limit), timeout, or other unexpected status fails the run rather than being misreported as a successful capacity test.

After reviewing the report, remove test data in the isolated staging database. Replace `<RUN_ID>` below with the runner's `run_id`. Review affected row counts before committing the transaction:

```sql
BEGIN;

DELETE FROM notifications
WHERE recipient_email LIKE 'crowdcast-load-<RUN_ID>-%@example.invalid';

DELETE FROM visit_events
WHERE booking_id IN (
  SELECT b.id
  FROM bookings b
  JOIN visitors v ON v.id = b.visitor_id
  WHERE v.email LIKE 'crowdcast-load-<RUN_ID>-%@example.invalid'
);

DELETE FROM bookings
WHERE visitor_id IN (
  SELECT id FROM visitors
  WHERE email LIKE 'crowdcast-load-<RUN_ID>-%@example.invalid'
);

DELETE FROM visitors
WHERE email LIKE 'crowdcast-load-<RUN_ID>-%@example.invalid';

-- Recompute the disposable slot counter from remaining bookings.
UPDATE slots s
SET booked_count = (
  SELECT COALESCE(SUM(b.visitor_count), 0)::INTEGER
  FROM bookings b
  WHERE b.slot_id = s.id AND b.status <> 'cancelled'
)
WHERE s.id = <DISPOSABLE_SLOT_ID>;

UPDATE slots
SET status = CASE
  WHEN status = 'closed' THEN 'closed'
  WHEN booked_count >= capacity THEN 'full'
  WHEN booked_count::NUMERIC / capacity >= 0.8 THEN 'almost_full'
  ELSE 'available'
END
WHERE id = <DISPOSABLE_SLOT_ID>;

-- Inspect rows/slot capacity here before committing.
COMMIT;
```

- [ ] Run the HTTP burst once on isolated staging and save the JSON report.
- [ ] Confirm 20 HTTP 201 responses, 80 HTTP 409 capacity conflicts, zero unexpected/transport errors, and `booked_count <= capacity`.
- [ ] Run a post-test slot/booking count reconciliation and confirm test notifications have been removed before re-enabling the staging worker.

## 7. Controlled user-acceptance pilot

Start with a small, invited group and an operator watching the admin dashboard. Keep a rollback/stop decision available throughout.

- [ ] Walk through public slot browsing, booking, and a slot becoming full.
- [ ] Verify a confirmation email is received, then request/open a management link.
- [ ] Verify cancellation releases reserved seats and an older link cannot be reused.
- [ ] Verify rescheduling moves the booking and updates both slot counters; verify the earlier link is invalid.
- [ ] Scan a ticket for entry, then exit. Confirm the booking becomes completed, management links are invalidated, and current occupancy falls on exit.
- [ ] Verify a closed slot cannot accept new bookings and stays closed after booking/occupancy refresh.
- [ ] Verify the staff/admin permissions for booking, scanning, dashboard, and notification operations.
- [ ] Record tester feedback, defects, response times, deployment SHA, test date, issue owner, and pass/fail per flow.
- [ ] Set explicit stop conditions: any overbooking, count mismatch, unauthorized booking mutation, leaked secret/visitor contact data, failed backup restore, or unmonitored critical alert blocks the pilot.

## 8. ML expectations

The ML API is experimental until real attendance data is sufficient. Its current training pipeline uses only rows with observed entry events for model evaluation; booking volume is the baseline. The updated pipeline requires at least 30 observed rows for chronological holdout evaluation and peak-period insights remain disabled unless Random Forest MAE beats the booked-visitors baseline.

- [ ] Record a count of observed attendance rows and a date range before judging ML.
- [ ] Do not substitute booking records or synthetic targets for attendance data.
- [ ] Keep peak forecasts hidden/unavailable until the model's holdout evaluation clears the documented gate.
- [ ] Do not make operational/capacity decisions solely from unvalidated predictions.

## Go/no-go record

Before inviting pilot users, the project owner should record the following in the pilot ticket:

- [ ] All four services deployed and health-checked
- [ ] Database backup and restore rehearsal passed
- [ ] Alerts delivered to a monitored destination
- [ ] Production sender domain verified and email flows received
- [ ] Concurrency regression and staging HTTP capacity test passed
- [ ] Booking/security/entry-exit acceptance tests passed
- [ ] Rollback, incident owner, and participant communication plan agreed
- [ ] ML availability/status represented truthfully
- [ ] Pilot scope, dates, participants, and success metrics approved

A completed PR or successful GitHub Actions run alone does not satisfy these deployment and operational gates.
