"""Health response should distinguish a live API from an available model."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from ml import api


class MLHealthTests(unittest.TestCase):
    def test_health_reports_degraded_when_model_is_not_available(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            missing_model = Path(directory) / "not-yet-trained.joblib"
            with patch.object(api, "DEFAULT_MODEL", missing_model):
                response = api.health()

        self.assertEqual(response["status"], "degraded")
        self.assertIs(response["model_loaded"], False)
        self.assertEqual(
            response["model_status"],
            "waiting_for_database_or_observed_attendance",
        )

    def test_health_reports_ready_when_model_artifact_exists(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            model = Path(directory) / "trained.joblib"
            model.write_bytes(b"test-model")
            with patch.object(api, "DEFAULT_MODEL", model):
                response = api.health()

        self.assertEqual(response["status"], "ok")
        self.assertIs(response["model_loaded"], True)
        self.assertEqual(response["model_status"], "ready")


if __name__ == "__main__":
    unittest.main()
