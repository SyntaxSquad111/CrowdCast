"""HTTP API for CrowdCast visitor-flow predictions."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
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
def predict_visitors(request: PredictionRequest) -> dict[str, float | int | str]:
    """Predict expected visitors for a future slot."""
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

    uvicorn.run("ml.api:app", host="127.0.0.1", port=8000, reload=False)
