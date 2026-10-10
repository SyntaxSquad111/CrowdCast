"""HTTP API for CrowdCast visitor-flow predictions."""

from __future__ import annotations

import os
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from ml.scripts.predict import DEFAULT_MODEL, predict

app = FastAPI(
    title="CrowdCast ML API",
    version="1.0.0",
    description="Visitor-flow prediction service for CrowdCast.",
)


class PredictionRequest(BaseModel):
    capacity: int = Field(gt=0)
    booking_count: int = Field(ge=0)
    booked_visitors: int = Field(ge=0)
    day_of_week: int = Field(ge=0, le=6)
    slot_hour: int = Field(ge=0, le=23)


@app.get("/health")
def health() -> dict[str, str | bool]:
    """Return service and model availability."""
    return {
        "status": "ok",
        "model_loaded": Path(DEFAULT_MODEL).exists(),
    }


@app.post("/predict")
def predict_visitors(
    request: PredictionRequest,
    x_ml_api_key: str | None = Header(default=None),
) -> dict[str, float | int | str]:
    """Predict expected visitors for a future slot."""
    expected_api_key = os.getenv("ML_API_KEY")
    if expected_api_key and x_ml_api_key != expected_api_key:
        raise HTTPException(status_code=401, detail="Invalid ML API key.")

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


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("ml.api:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=False)
