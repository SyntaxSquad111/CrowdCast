"""Tests for resilient ML model bootstrapping without PostgreSQL access."""

from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

from ml.runtime_model import (
    DEFAULT_RETRY_INTERVAL_SECONDS,
    ensure_model_available,
    refresh_model_periodically,
    resolve_model_refresh_interval_seconds,
    resolve_retry_interval_seconds,
)


class RuntimeModelBootstrapTests(unittest.IsolatedAsyncioTestCase):
    async def test_retries_after_temporary_database_failure(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            model_path = Path(directory) / "test-model.joblib"
            attempts = 0
            output = StringIO()

            def train_fn() -> None:
                nonlocal attempts
                attempts += 1
                if attempts == 1:
                    raise ConnectionError(
                        "postgresql://private-user:private-password@db.example/crowdcast"
                    )
                model_path.write_bytes(b"test-model")

            async def run_in_thread(function):
                return function()

            async def no_wait(_seconds: float) -> None:
                await asyncio.sleep(0)

            with redirect_stdout(output):
                await ensure_model_available(
                    model_path=model_path,
                    train_fn=train_fn,
                    retry_interval_seconds=1,
                    sleep=no_wait,
                    run_in_thread=run_in_thread,
                )

            self.assertEqual(attempts, 2)
            self.assertTrue(model_path.is_file())
            self.assertNotIn("private-password", output.getvalue())
            events = [json.loads(line) for line in output.getvalue().splitlines()]
            self.assertEqual(events[0]["event"], "ml.model_bootstrap_retry")
            self.assertEqual(events[0]["error_type"], "ConnectionError")
            self.assertEqual(events[-1]["event"], "ml.model_ready")

    async def test_does_not_retrain_when_model_already_exists(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            model_path = Path(directory) / "test-model.joblib"
            model_path.write_bytes(b"existing-model")

            def train_fn() -> None:
                self.fail("Training must not run when a model already exists.")

            await ensure_model_available(model_path=model_path, train_fn=train_fn)
            self.assertTrue(model_path.is_file())

    async def test_retries_when_training_has_no_observed_rows(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            model_path = Path(directory) / "test-model.joblib"
            attempts = 0

            def train_fn() -> None:
                nonlocal attempts
                attempts += 1
                if attempts < 3:
                    raise ValueError("No observed visit-event rows are available.")
                model_path.write_bytes(b"trained-model")

            async def run_in_thread(function):
                return function()

            async def no_wait(_seconds: float) -> None:
                await asyncio.sleep(0)

            await ensure_model_available(
                model_path=model_path,
                train_fn=train_fn,
                retry_interval_seconds=1,
                sleep=no_wait,
                run_in_thread=run_in_thread,
            )

            self.assertEqual(attempts, 3)
            self.assertTrue(model_path.is_file())

    def test_retry_interval_uses_a_safe_positive_value(self) -> None:
        self.assertEqual(resolve_retry_interval_seconds(15), 15)
        self.assertEqual(resolve_retry_interval_seconds("30"), 30)
        self.assertEqual(
            resolve_retry_interval_seconds("invalid"),
            DEFAULT_RETRY_INTERVAL_SECONDS,
        )
        self.assertEqual(
            resolve_retry_interval_seconds(0),
            DEFAULT_RETRY_INTERVAL_SECONDS,
        )

    def test_model_refresh_interval_uses_a_safe_positive_value(self) -> None:
        self.assertEqual(resolve_model_refresh_interval_seconds(120), 120)
        self.assertEqual(resolve_model_refresh_interval_seconds("600"), 600)
        self.assertEqual(
            resolve_model_refresh_interval_seconds("invalid"),
            21600,
        )
        self.assertEqual(resolve_model_refresh_interval_seconds(0), 21600)

    async def test_periodically_refreshes_an_existing_model(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            model_path = Path(directory) / "ready-model.joblib"
            model_path.write_bytes(b"existing-model")
            calls = 0
            sleep_calls = []

            def train_fn() -> None:
                nonlocal calls
                calls += 1
                model_path.write_bytes(b"refreshed-model")

            async def fake_sleep(seconds: float) -> None:
                sleep_calls.append(seconds)
                if len(sleep_calls) == 2:
                    raise asyncio.CancelledError()

            async def run_in_thread(function):
                return function()

            with self.assertRaises(asyncio.CancelledError):
                await refresh_model_periodically(
                    model_path=model_path,
                    train_fn=train_fn,
                    refresh_interval_seconds=10,
                    sleep=fake_sleep,
                    run_in_thread=run_in_thread,
                )

            self.assertEqual(calls, 1)
            self.assertEqual(sleep_calls, [10, 10])
            self.assertEqual(model_path.read_bytes(), b"refreshed-model")


if __name__ == "__main__":
    unittest.main()
