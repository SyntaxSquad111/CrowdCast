"""Predict expected visitors and occupancy for a future slot."""

from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import pandas as pd

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_MODEL = PROJECT_ROOT / "ml" / "models" / "visitor_flow_model.joblib"

FEATURE_COLUMNS = [
    "capacity",
    "booking_count",
    "booked_visitors",
    "day_of_week",
    "slot_hour",
    "booked_occupancy_percent",
]


def crowd_level(occupancy_percent: float) -> str:
    """Match the application's slot-status thresholds."""
    if occupancy_percent >= 100:
        return "Full"
    if occupancy_percent >= 80:
        return "Almost Full"
    return "Available"


def validate_inputs(
    capacity: int,
    booking_count: int,
    booked_visitors: int,
    day_of_week: int,
    slot_hour: int,
) -> None:
    if capacity <= 0:
        raise ValueError("capacity must be greater than 0")
    if booking_count < 0:
        raise ValueError("booking_count cannot be negative")
    if booked_visitors < 0:
        raise ValueError("booked_visitors cannot be negative")
    if booked_visitors > capacity:
        raise ValueError("booked_visitors cannot exceed capacity")
    if day_of_week not in range(7):
        raise ValueError("day_of_week must be between 0 (Monday) and 6 (Sunday)")
    if slot_hour not in range(24):
        raise ValueError("slot_hour must be between 0 and 23")


def predict(
    model_path: Path,
    capacity: int,
    booking_count: int,
    booked_visitors: int,
    day_of_week: int,
    slot_hour: int,
) -> dict[str, float | int | str]:
    if not model_path.exists():
        raise FileNotFoundError(
            f"Model not found: {model_path}. Run train_model.py first."
        )

    validate_inputs(
        capacity, booking_count, booked_visitors, day_of_week, slot_hour
    )

    booked_occupancy_percent = round(booked_visitors / capacity * 100, 2)
    features = pd.DataFrame(
        [
            [
                capacity,
                booking_count,
                booked_visitors,
                day_of_week,
                slot_hour,
                booked_occupancy_percent,
            ]
        ],
        columns=FEATURE_COLUMNS,
    )

    model = joblib.load(model_path)
    raw_prediction = float(model.predict(features)[0])

    # A visitor count cannot be negative or exceed the slot capacity.
    predicted_visitors = round(max(0.0, min(raw_prediction, float(capacity))), 2)
    predicted_occupancy_percent = round(
        predicted_visitors / capacity * 100, 2
    )

    return {
        "predicted_visitors": predicted_visitors,
        "predicted_occupancy_percent": predicted_occupancy_percent,
        "crowd_level": crowd_level(predicted_occupancy_percent),
        "capacity": capacity,
        "booked_visitors": booked_visitors,
        "booked_occupancy_percent": booked_occupancy_percent,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capacity", type=int, required=True)
    parser.add_argument("--booking-count", type=int, required=True)
    parser.add_argument("--booked-visitors", type=int, required=True)
    parser.add_argument(
        "--day-of-week",
        type=int,
        required=True,
        help="0=Monday, 1=Tuesday, ..., 6=Sunday",
    )
    parser.add_argument("--slot-hour", type=int, required=True, help="0-23")
    parser.add_argument("--model", default=str(DEFAULT_MODEL))
    args = parser.parse_args()

    result = predict(
        model_path=Path(args.model),
        capacity=args.capacity,
        booking_count=args.booking_count,
        booked_visitors=args.booked_visitors,
        day_of_week=args.day_of_week,
        slot_hour=args.slot_hour,
    )

    print("Visitor Flow Prediction")
    print(f"Predicted visitors: {result['predicted_visitors']}")
    print(f"Predicted occupancy: {result['predicted_occupancy_percent']}%")
    print(f"Crowd level: {result['crowd_level']}")
    print(f"Booked visitors: {result['booked_visitors']}")
    print(f"Booked occupancy: {result['booked_occupancy_percent']}%")


if __name__ == "__main__":
    main()
