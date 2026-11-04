"""Training evaluation must use observed outcomes and a chronological holdout."""

from __future__ import annotations

import json
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

import joblib
import pandas as pd

from ml.scripts.train_model import train_model


def make_dataset(observed_count: int, fallback_count: int = 0) -> pd.DataFrame:
    rows = []
    start = date(2026, 1, 1)
    for index in range(observed_count + fallback_count):
        slot_date = start + timedelta(days=index)
        day_of_week = slot_date.weekday()
        booked_visitors = 50 - 2 * day_of_week
        observed = index < observed_count
        rows.append({
            "slot_id": index + 1,
            "slot_date": slot_date.isoformat(),
            "start_time": "10:00:00",
            "capacity": 100,
            "booking_count": 10 + day_of_week,
            "booked_visitors": booked_visitors,
            "day_of_week": day_of_week,
            "slot_hour": 10,
            "booked_occupancy_percent": round(booked_visitors, 2),
            "target_visitors": 10 + 8 * day_of_week if observed else booked_visitors,
            "target_source": "observed" if observed else "booking_fallback",
        })
    return pd.DataFrame(rows)


class TrainingEvaluationTests(unittest.TestCase):
    def test_uses_chronological_holdout_and_compares_to_bookings_baseline(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dataset_path = root / "dataset.csv"
            model_path = root / "model.joblib"
            metadata_path = root / "metadata.json"
            make_dataset(40, fallback_count=5).to_csv(dataset_path, index=False)

            train_model(dataset_path, model_path, metadata_path)
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))

            self.assertTrue(model_path.is_file())
            self.assertEqual(joblib.load(model_path).n_jobs, 1)
            self.assertEqual(metadata["dataset_rows"], 45)
            self.assertEqual(metadata["training_rows"], 40)
            self.assertEqual(metadata["target_source_used"], "observed")

            evaluation = metadata["evaluation"]
            self.assertEqual(evaluation["method"], "chronological_holdout")
            self.assertEqual(evaluation["train_rows"], 32)
            self.assertEqual(evaluation["evaluation_rows"], 8)
            self.assertGreaterEqual(
                evaluation["holdout_start_date"],
                "2026-01-01",
            )
            self.assertEqual(evaluation["baseline"]["name"], "booked_visitors")
            self.assertIn("mae", evaluation["baseline"])
            self.assertIn("rmse", evaluation["baseline"])
            self.assertIn("mae", evaluation["random_forest"])
            self.assertIn("rmse", evaluation["random_forest"])
            self.assertIn("r2", evaluation["random_forest"])
            self.assertTrue(metadata["peak_period_predictions"]["enabled"])

    def test_small_observed_dataset_is_not_claimed_as_evaluated_or_peak_ready(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            dataset_path = root / "dataset.csv"
            model_path = root / "model.joblib"
            metadata_path = root / "metadata.json"
            make_dataset(5, fallback_count=4).to_csv(dataset_path, index=False)

            train_model(dataset_path, model_path, metadata_path)
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))

            self.assertEqual(joblib.load(model_path).n_jobs, 1)
            self.assertEqual(metadata["training_rows"], 5)
            self.assertIsNone(metadata["evaluation"])
            self.assertFalse(metadata["peak_period_predictions"]["enabled"])
            self.assertEqual(
                metadata["peak_period_predictions"]["reason"],
                "insufficient_observed_rows",
            )


if __name__ == "__main__":
    unittest.main()
