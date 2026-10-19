# Module 3 dataset pipeline

`build_dataset.py` reads the existing PostgreSQL booking, slot, and visit-event tables and creates one training row per slot.

## Target definition

- If a slot has recorded entry events, `target_visitors` is the observed number of visitors entering that slot.
- If a slot has no entry scans yet, `target_visitors` falls back to `booked_visitors` so the dataset remains usable while the system is collecting real attendance history.
- `target_source` identifies which target was used: `observed` or `booking_fallback`.

## Run

From the repository root:

```powershell
cd ml
python -m pip install -r requirements.txt
cd ..
python ml/scripts/build_dataset.py
```

The default output is:

```text
ml/data/visitor_flow_dataset.csv
```

The generated CSV is intentionally ignored by Git because it may contain project data. Do not commit real visitor PII or production database extracts.

## Deployment behavior

The ML web service build installs dependencies only; it does not query PostgreSQL or train a model as part of the image build. At runtime, `ml.runtime_model` starts a background bootstrap task that retries dataset extraction and model training at the interval configured by `ML_BOOTSTRAP_RETRY_INTERVAL_SECONDS` (default 60 seconds). This allows the HTTP service to start while PostgreSQL is temporarily unavailable or while no observed attendance rows have been collected yet.

The `/health` response reports `model_loaded: false` and a degraded model status until training succeeds. Prediction requests return HTTP 503 while no model artifact exists; the application does not fabricate predictions or silently train from booking-fallback targets. Once PostgreSQL is reachable and at least one observed attendance row exists, the existing training script can build the experimental model. Evaluation remains skipped until the configured minimum observed-row threshold is reached.
