"""
ml/models/common.py
──────────────────
Shared helpers for volume regressor and structure classifier:
  - load_dataset()          – reads the cleaned CSV, drops fallback rows
  - get_features_targets()  – splits into X / y with correct dtypes
  - train_test_splitter()   – stratified 80/20 split (stratify on label)
  - encode_categoricals()   – one-hot encode via sklearn ColumnTransformer
  - save_model / load_model – joblib round-trip
"""

from __future__ import annotations
import hashlib
import json
import os
from datetime import datetime, timezone
import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.pipeline import Pipeline

# ── paths ──────────────────────────────────────────────────────────────────────
ROOT       = os.path.dirname(os.path.abspath(__file__))
ML_ROOT    = os.path.dirname(ROOT)
PROCESSED  = os.path.join(ML_ROOT, "data", "processed")
ARTIFACTS  = os.path.join(ML_ROOT, "artifacts")

DATASET_CSV = os.path.join(PROCESSED, "jalsetu_ml_dataset.csv")
MANIFEST_PATH = os.path.join(ARTIFACTS, "manifest.json")

# Bump whenever the feature set, training data or hyperparameters change.
MODEL_VERSION = "rf-v7"

# ── feature columns (mirrors build_dataset.py DATA_DICTIONARY) ────────────────
# These are the columns used as INPUT features for the models.
# Identical for both regressor and classifier.
NUMERIC_FEATURES = [
    "rainfall_mm", "seasonality_index", "total_area_m2", "runoff_coeff_C",
    "first_flush_pct", "soil_k_mmhr", "gw_depth_m", "slope_pct",
    "population", "lpcd", "dry_months", "roof_age_yr",
]
CATEGORIC_FEATURES = ["roof_material", "soil_type", "building_type"]
FEATURE_COLS = NUMERIC_FEATURES + CATEGORIC_FEATURES

# Targets
TARGET_REGRESS   = "observed_harvest_m3"   # Objective 2
TARGET_CLASSIFY  = "structure_label"        # Objective 3
TARGET_PHYSICS   = "physics_harvest_m3"     # for ML-vs-physics comparison
TARGET_SCORE     = "recharge_score"         # for comparison
TARGET_DEVIATION = "deviation_pct"          # for comparison

# The volume regressor also receives the physics prediction as an input feature:
# observed = physics × systematic deviation, so the forest learns the deviation
# instead of re-deriving the whole volume. This roughly halves test MAE and
# lets a smaller forest (100 trees) beat the previous 300-tree model.
VOLUME_NUMERIC_FEATURES = NUMERIC_FEATURES + [TARGET_PHYSICS]
VOLUME_FEATURE_COLS = VOLUME_NUMERIC_FEATURES + CATEGORIC_FEATURES

# Metadata columns to keep alongside predictions (not used as features)
META_COLS = ["site_id", "district", "state", "region", "year", "lat", "lon"]


def load_dataset(drop_fallback_year_zero: bool = True) -> pd.DataFrame:
    """
    Load the cleaned dataset CSV.
    Rows with year==0 come from the IMD-normal fallback (Surat) and
    are dropped before training to avoid phantom data points.
    """
    df = pd.read_csv(DATASET_CSV, encoding="utf-8")
    if drop_fallback_year_zero:
        n_before = len(df)
        df = df[df["year"] > 0].reset_index(drop=True)
        dropped = n_before - len(df)
        if dropped:
            print(f"  [common] Dropped {dropped} fallback year=0 rows → {len(df)} training rows")
    return df


def get_features_targets(
    df: pd.DataFrame,
    target_col: str = TARGET_REGRESS,
    feature_cols: list[str] | None = None,
) -> tuple[pd.DataFrame, pd.Series]:
    """
    Return (X, y) where X contains only the feature columns (numeric + categorical),
    and y is the requested target column.

    The volume regressor defaults to VOLUME_FEATURE_COLS (which includes the
    physics prediction); the classifier uses FEATURE_COLS.
    """
    if feature_cols is None:
        feature_cols = VOLUME_FEATURE_COLS if target_col == TARGET_REGRESS else FEATURE_COLS
    missing = [c for c in feature_cols if c not in df.columns]
    if missing:
        raise ValueError(f"Missing feature columns in dataset: {missing}")
    X = df[feature_cols].copy()
    y = df[target_col].copy()
    return X, y


def build_preprocessor(numeric_features: list[str] | None = None) -> ColumnTransformer:
    """
    ColumnTransformer that:
      - passes numeric features through unchanged (already scaled-suitable
        but tree models don't require scaling; kept raw for SHAP interpretability)
      - one-hot encodes categorical features (drop_first=False so all levels
        are visible to SHAP; multicollinearity is irrelevant for trees)
    """
    num_cols = list(numeric_features) if numeric_features is not None else list(NUMERIC_FEATURES)
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", "passthrough", num_cols),
            ("cat", OneHotEncoder(
                handle_unknown="ignore",
                sparse_output=False,
                dtype=np.float64,
            ), CATEGORIC_FEATURES),
        ],
        remainder="drop",
    )
    return preprocessor


def get_encoded_feature_names(
    preprocessor: ColumnTransformer,
    numeric_features: list[str] | None = None,
) -> list[str]:
    """
    After fitting, extract the actual column names of the transformed feature
    matrix. Needed so SHAP can show meaningful feature names.
    """
    num_names = list(numeric_features) if numeric_features is not None else list(NUMERIC_FEATURES)
    cat_names = list(preprocessor.named_transformers_["cat"].get_feature_names_out(CATEGORIC_FEATURES))
    return num_names + cat_names


def train_test_splitter(
    X: pd.DataFrame,
    y: pd.Series,
    test_size: float = 0.20,
    random_state: int = 42,
    stratify: pd.Series | None = None,
) -> tuple:
    """
    Wrapper around sklearn train_test_split with deterministic seed.
    For classification, pass stratify=y for balanced class proportions.
    """
    return train_test_split(
        X, y,
        test_size=test_size,
        random_state=random_state,
        stratify=stratify,
    )


def cross_validate_model(pipeline: Pipeline, X: pd.Series, y: pd.Series,
                         cv: int = 5, scoring: str = "r2") -> dict:
    """
    Run K-fold cross-validation and return summary dict.
    """
    scores = cross_val_score(pipeline, X, y, cv=cv, scoring=scoring, n_jobs=-1)
    return {
        "scoring": scoring,
        "cv_folds": cv,
        "mean": float(scores.mean()),
        "std": float(scores.std()),
        "scores": scores.tolist(),
    }


def save_model(pipeline: Pipeline, name: str) -> str:
    """Save fitted pipeline to ARTIFACTS/{name}.joblib (compressed). Returns path."""
    os.makedirs(ARTIFACTS, exist_ok=True)
    path = os.path.join(ARTIFACTS, f"{name}.joblib")
    joblib.dump(pipeline, path, compress=3)
    print(f"  [saved] {path}")
    return path


def build_pipeline(step_name: str, estimator, numeric_features: list[str] | None = None) -> Pipeline:
    """Assemble preprocessor + estimator with the expected named step."""
    return Pipeline([
        ("preprocessor", build_preprocessor(numeric_features)),
        (step_name, estimator),
    ])


def feature_importance_frame(
    pipeline: Pipeline,
    step_name: str,
    numeric_features: list[str] | None = None,
) -> pd.DataFrame:
    """Encoded features ranked by the fitted tree estimator's importances."""
    preprocessor = pipeline.named_steps["preprocessor"]
    importances = pipeline.named_steps[step_name].feature_importances_
    return (
        pd.DataFrame({
            "feature": get_encoded_feature_names(preprocessor, numeric_features),
            "importance": np.round(importances, 6),
        })
        .sort_values("importance", ascending=False)
        .reset_index(drop=True)
    )


def write_json(path: str, payload) -> str:
    """Write a JSON artifact (creating parent dirs) and return the path."""
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"  [saved] {path}")
    return path


def load_model(name: str) -> Pipeline:
    """Load fitted pipeline from ARTIFACTS/{name}.joblib."""
    path = os.path.join(ARTIFACTS, f"{name}.joblib")
    return joblib.load(path)


def file_sha256(path: str) -> str:
    """Streaming SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_model_manifest(model_version: str = MODEL_VERSION) -> str:
    """
    Write `ml/artifacts/manifest.json` describing the trained artifacts.

    The API uses this manifest to expose a reproducible model version and to
    verify that the joblib files on disk match what was trained. It is written
    after every `python -m ml.models` run, so Render/CI builds stay in sync.
    """
    artifact_names = ["volume_regressor.joblib", "structure_classifier.joblib"]
    artifacts = {}
    for name in artifact_names:
        path = os.path.join(ARTIFACTS, name)
        if not os.path.exists(path):
            raise FileNotFoundError(f"Cannot write manifest — missing artifact: {path}")
        artifacts[name] = {
            "sha256": file_sha256(path),
            "bytes": os.path.getsize(path),
        }

    dataset = {}
    if os.path.exists(DATASET_CSV):
        dataset = {
            "file": os.path.basename(DATASET_CSV),
            "sha256": file_sha256(DATASET_CSV),
            "bytes": os.path.getsize(DATASET_CSV),
        }

    manifest = {
        "model_version": model_version,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "artifacts": artifacts,
        "dataset": dataset,
        "features": {
            "numeric": NUMERIC_FEATURES,
            "categorical": CATEGORIC_FEATURES,
            "volume_numeric": VOLUME_NUMERIC_FEATURES,
        },
    }
    for key, filename in (
        ("volume_eval", "volume_eval.json"),
        ("structure_eval", "structure_eval.json"),
        ("validation_vs_physics", "validation_vs_physics.json"),
    ):
        path = os.path.join(ARTIFACTS, filename)
        if os.path.exists(path):
            try:
                with open(path, encoding="utf-8") as f:
                    manifest[key] = json.load(f)
            except (OSError, json.JSONDecodeError):
                pass

    return write_json(MANIFEST_PATH, manifest)
