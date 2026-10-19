"""HTTP API for CrowdCast visitor-flow predictions."""

from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager, suppress
from datetime import date as Date
from pathlib import Path
import secrets

from fastapi import FastAPI, Header, HTTPException, Query
from pydantic import BaseModel, Field

from ml.runtime_model import ensure_model_available, refresh_model_periodically
from ml.peak_periods import get_peak_period_predictions
from ml.scripts.predict import DEFAULT_MODEL, predict

@asynccontextmanager
async def lifespan(application: FastAPI):
    # Don't make process startup wait for PostgreSQL or historical attendance.
    # The bootstrap task retries until a real model artifact can be trained.
    bootstrap_task = asyncio.create_task(ensure_model_available())
    refresh_task = asyncio.create_task(refresh_model_periodically())
    application.state.model_bootstrap_task = bootstrap_task
    application.state.model_refresh_task = refresh_task
    try:
        yield
    finally:
        for task in (bootstrap_task, refresh_task):
            task.cancel()
        for task in (bootstrap_task, refresh_task):
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(
    title="CrowdCast ML API",
    version="1.0.0",
    description="Visitor-flow prediction service for CrowdCast.",
    lifespan=lifespan,
)


class PredictionRequest(BaseModel):
    capacity: int = Field(gt=0)
    booking_count: int = Field(ge=0)
    booked_visitors: int = Field(ge=0)
    day_of_week: int = Field(ge=0, le=6)
    slot_hour: int = Field(ge=0, le=23)


def _require_ml_api_key(candidate: str | None) -> None:
    expected_api_key = os.getenv("ML_API_KEY")
    if expected_api_key and not secrets.compare_digest(candidate or "", expected_api_key):
        raise HTTPException(status_code=401, detail="Invalid ML API key.")


@app.get("/health")
def health() -> dict[str, str | bool]:
    """Liveness check; model availability is reported separately from process health."""
    model_loaded = Path(DEFAULT_MODEL).is_file()
    return {
        "status": "ok" if model_loaded else "degraded",
        "model_loaded": model_loaded,
        "model_status": "ready" if model_loaded else "waiting_for_database_or_observed_attendance",
    }


@app.post("/predict")
def predict_visitors(
    request: PredictionRequest,
    x_ml_api_key: str | None = Header(default=None),
) -> dict[str, float | int | str]:
    """Predict expected visitors for a future slot."""
    _require_ml_api_key(x_ml_api_key)

    try:
        return predict(
            model_path=DEFAULT_MODEL,
            capacity=request.capacity,
            booking_count=request.booking_count,
            booked_visitors=request.booked_visitors,
            day_of_week=request.day_of_week,
            slot_hour=request.slot_hour,
        )
    except FileNotFoundError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.get("/peak-periods")
def peak_periods(
    target_date: Date | None = Query(default=None, alias="date"),
    limit: int = Query(default=5, ge=1, le=20),
    x_ml_api_key: str | None = Header(default=None),
) -> dict:
    """Rank upcoming slots by expected visitors only when evaluation supports it."""
    _require_ml_api_key(x_ml_api_key)
    try:
        return get_peak_period_predictions(target_date=target_date, limit=limit)
    except Exception as error:
        # Raw database exceptions may include connection strings; keep responses safe.
        raise HTTPException(
            status_code=503,
            detail="Peak-period forecasts are temporarily unavailable.",
        ) from error


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("ml.api:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=False)
