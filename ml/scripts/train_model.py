"""Train the Module 3 visitor-flow prediction model."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import train_test_split

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET = PROJECT_ROOT / "ml" / "data" / "visitor_flow_dataset.csv"
DEFAULT_MODEL = PROJECT_ROOT / "ml" / "models" / "visitor_flow_model.joblib"
DEFAULT_METADATA = PROJECT_ROOT / "ml" / "models" / "model_metadata.json"

FEATURE_COLUMNS = [
    "capacity",
    "booking_count",
    "booked_visitors",
    "day_of_week",
    "slot_hour",
    "booked_occupancy_percent",
]
TARGET_COLUMN = "target_visitors"
MIN_EVALUATION_ROWS = 10


def train_model(dataset_path: Path, model_path: Path, metadata_path: Path) -> None:
    if not dataset_path.exists():
        raise FileNotFoundError(
            f"Dataset not found: {dataset_path}. Run build_dataset.py first."
        )

    dataframe = pd.read_csv(dataset_path)
    missing_columns = [
        column
        for column in FEATURE_COLUMNS + [TARGET_COLUMN, "target_source"]
        if column not in dataframe.columns
    ]
    if missing_columns:
        raise ValueError(f"Dataset is missing columns: {', '.join(missing_columns)}")

    observed = dataframe[dataframe["target_source"] == "observed"].copy()
    if observed.empty:
        raise ValueError("No observed visit-event rows are available for training.")

    X = observed[FEATURE_COLUMNS]
    y = observed[TARGET_COLUMN]

    model = RandomForestRegressor(
        n_estimators=200,
        random_state=42,
        min_samples_leaf=1,
    )

    evaluation = None
    if len(observed) >= MIN_EVALUATION_ROWS:
        X_train, X_test, y_train, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42
        )
        model.fit(X_train, y_train)
        predictions = model.predict(X_test)
        evaluation = {
            "mae": round(float(mean_absolute_error(y_test, predictions)), 4),
            "rmse": round(float(mean_squared_error(y_test, predictions) ** 0.5), 4),
            "r2": round(float(r2_score(y_test, predictions)), 4),
            "evaluation_rows": len(y_test),
        }
        print("Evaluation metrics:")
        print(json.dumps(evaluation, indent=2))
    else:
        print(
            f"Evaluation skipped: only {len(observed)} observed rows available; "
            f"at least {MIN_EVALUATION_ROWS} are required."
        )

    # Refit on every observed row before saving the production model artifact.
    model.fit(X, y)

    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, model_path)

    metadata = {
        "model_type": "RandomForestRegressor",
        "target": TARGET_COLUMN,
        "features": FEATURE_COLUMNS,
        "training_rows": len(observed),
        "dataset_rows": len(dataframe),
        "target_source_used": "observed",
        "evaluation": evaluation,
        "random_state": 42,
    }
    metadata_path.parent.mkdir(parents=True, exist_ok=True)
    metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print(f"Model saved to: {model_path}")
    print(f"Metadata saved to: {metadata_path}")
    print(f"Training rows: {len(observed)}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", default=str(DEFAULT_DATASET))
    parser.add_argument("--model", default=str(DEFAULT_MODEL))
    parser.add_argument("--metadata", default=str(DEFAULT_METADATA))
    args = parser.parse_args()

    train_model(Path(args.dataset), Path(args.model), Path(args.metadata))


if __name__ == "__main__":
    main()
