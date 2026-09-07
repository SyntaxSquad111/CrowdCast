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
