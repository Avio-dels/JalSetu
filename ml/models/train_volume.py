"""
ml/models/train_volume.py
─────────────────────────
Objective 2: Train a RandomForestRegressor to predict observed_harvest_m3.

Outputs saved to ml/artifacts/:
  - volume_regressor.joblib    (fitted sklearn Pipeline)
  - volume_eval.json           (test-set metrics)
  - volume_cv.json             (cross-validation summary)
  - volume_feature_importance.csv
"""

from __future__ import annotations
import os
import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import (
    mean_absolute_error, mean_squared_error, r2_score,
    mean_absolute_percentage_error,
)

from .common import (
    load_dataset, get_features_targets, train_test_splitter,
    cross_validate_model, build_pipeline, feature_importance_frame,
    write_json, save_model,
    ARTIFACTS, TARGET_REGRESS, TARGET_PHYSICS, VOLUME_NUMERIC_FEATURES,
)


def _regression_metrics(y_true, y_pred) -> dict:
    return {
        "R2":       round(r2_score(y_true, y_pred), 4),
        "MAE_m3":   round(mean_absolute_error(y_true, y_pred), 4),
        "RMSE_m3":  round(float(np.sqrt(mean_squared_error(y_true, y_pred))), 4),
        "MAPE_pct": round(mean_absolute_percentage_error(y_true, y_pred) * 100, 2),
        "n":        len(y_true),
    }


def train_volume_model(random_state: int = 42) -> dict:
    """
    Train and evaluate the volume regressor.
    Returns a summary dict with metrics and paths.
    """
    print("\n═══════════════════════════════════════════════════════════════")
    print(" Objective 2 — Volume Regressor (RandomForest)")
    print("═══════════════════════════════════════════════════════════════\n")

    # ── 1. Load data ───────────────────────────────────────────────────────────
    print("[1/6] Loading cleaned dataset ...")
    df = load_dataset()
    print(f"  {len(df):,} rows × {len(df.columns)} cols")

    X, y = get_features_targets(df, target_col=TARGET_REGRESS)
    print(f"  Target: {TARGET_REGRESS}")
    print(f"  Target range: [{y.min():.2f}, {y.max():.2f}]  (mean={y.mean():.2f})")

    # ── 2. Train/test split ────────────────────────────────────────────────────
    print("\n[2/6] Train/test split (80/20) ...")
    X_train, X_test, y_train, y_test = train_test_splitter(X, y)
    print(f"  Train: {len(X_train):,}  |  Test: {len(X_test):,}")

    # ── 3. Build pipeline ──────────────────────────────────────────────────────
    print("\n[3/6] Building pipeline (ColumnTransformer + RandomForestRegressor) ...")
    pipeline = build_pipeline("regressor", RandomForestRegressor(
        n_estimators=100,        # physics feature lets a 100-tree forest beat the old 300
        max_depth=None,          # let trees grow fully (ensemble handles overfitting)
        min_samples_leaf=5,      # mild regularisation
        n_jobs=-1,
        random_state=random_state,
    ), numeric_features=VOLUME_NUMERIC_FEATURES)

    # ── 4. Fit ─────────────────────────────────────────────────────────────────
    print("\n[4/6] Fitting model ...")
    pipeline.fit(X_train, y_train)
    print("  Done.")

    # ── 5. Evaluate ────────────────────────────────────────────────────────────
    print("\n[5/6] Evaluation ...")
    y_pred = pipeline.predict(X_test)
    y_train_pred = pipeline.predict(X_train)

    metrics = {
        "train": _regression_metrics(y_train, y_train_pred),
        "test":  _regression_metrics(y_test, y_pred),
    }

    # ── Compare to physics baseline ────────────────────────────────────────────
    y_test_physics = df.loc[y_test.index, TARGET_PHYSICS]
    physics_metrics = {
        "R2_vs_observed":      round(r2_score(y_test, y_test_physics), 4),
        "MAE_m3_vs_observed":  round(mean_absolute_error(y_test, y_test_physics), 4),
        "RMSE_m3_vs_observed": round(float(np.sqrt(mean_squared_error(y_test, y_test_physics))), 4),
    }
    metrics["physics_baseline"] = physics_metrics

    beats_physics = "  ✓ ML > physics" if metrics["test"]["R2"] > physics_metrics["R2_vs_observed"] else ""
    print("  ┌─────────────────────────────────────────────────────────┐")
    print("  │  Volume Regressor — Test Set                           │")
    print("  ├──────────────────┬──────────┬──────────┬────────────────┤")
    print("  │                  │   ML RF  │  Physics │  Δ (ML-better) │")
    print(f"  │ R²               │  {metrics['test']['R2']:.4f}  │  {physics_metrics['R2_vs_observed']:.4f}  │{beats_physics:<16s}│")
    print(f"  │ MAE (m³)         │  {metrics['test']['MAE_m3']:.2f}  │  {physics_metrics['MAE_m3_vs_observed']:.2f}  │                │")
    print(f"  │ RMSE (m³)        │  {metrics['test']['RMSE_m3']:.2f}  │  {physics_metrics['RMSE_m3_vs_observed']:.2f}  │                │")
    print("  └──────────────────┴──────────┴──────────┴────────────────┘")

    # ── Cross-validation ───────────────────────────────────────────────────────
    print("\n      5-fold CV (R²) ...")
    cv_result = cross_validate_model(pipeline, X_train, y_train, cv=5, scoring="r2")
    metrics["cv_5fold_R2"] = {
        "mean": round(cv_result["mean"], 4),
        "std":  round(cv_result["std"], 4),
    }
    print(f"  CV R² = {cv_result['mean']:.4f} ± {cv_result['std']:.4f}")

    # ── Feature importance ─────────────────────────────────────────────────────
    fi_df = feature_importance_frame(pipeline, "regressor", VOLUME_NUMERIC_FEATURES)
    metrics["top_10_features"] = fi_df.head(10).to_dict("records")

    # ── 6. Save ────────────────────────────────────────────────────────────────
    print("\n[6/6] Saving artefacts ...")
    save_model(pipeline, "volume_regressor")
    write_json(os.path.join(ARTIFACTS, "volume_eval.json"), metrics)

    fi_path = os.path.join(ARTIFACTS, "volume_feature_importance.csv")
    fi_df.to_csv(fi_path, index=False)
    print(f"  [saved] {fi_path}")

    write_json(os.path.join(ARTIFACTS, "volume_cv.json"), cv_result)

    return metrics


def main():
    metrics = train_volume_model()
    print("\n✓ Objective 2 complete.")
    return metrics


if __name__ == "__main__":
    main()
