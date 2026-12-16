"""
ml/models/validate_vs_physics.py
────────────────────────────────
ML vs Physics comparison: head-to-head on test set.
Outputs: ml/reports/ml_vs_physics_report.md
"""

from __future__ import annotations
import json, os
import numpy as np
import pandas as pd
from sklearn.metrics import (
    r2_score, mean_absolute_error, mean_squared_error,
)

from .common import (
    load_dataset, get_features_targets, train_test_splitter,
    ARTIFACTS, TARGET_REGRESS, TARGET_PHYSICS, TARGET_DEVIATION,
)


def validate_vs_physics(random_state: int = 42) -> dict:
    """
    Compare volume regressor predictions against fixed-C physics.
    """
    print("\n═══════════════════════════════════════════════════════════════")
    print(" Validation — ML Regressor vs Fixed-C Physics")
    print("═══════════════════════════════════════════════════════════════\n")

    import joblib

    # Load data
    df = load_dataset()
    X, y = get_features_targets(df, target_col=TARGET_REGRESS)
    _, X_test, _, y_test = train_test_splitter(X, y, random_state=random_state)

    # Load fitted pipeline and predict
    pipe = joblib.load(os.path.join(ARTIFACTS, "volume_regressor.joblib"))
    y_ml = pipe.predict(X_test)

    # Physics predictions for the same test rows
    idx = y_test.index
    y_physics = df.loc[idx, TARGET_PHYSICS].values
    deviation = df.loc[idx, TARGET_DEVIATION].values

    # ── Metrics ────────────────────────────────────────────────────────────────
    ml_mae  = mean_absolute_error(y_test, y_ml)
    ml_rmse = float(np.sqrt(mean_squared_error(y_test, y_ml)))
    ml_r2   = r2_score(y_test, y_ml)

    ph_mae  = mean_absolute_error(y_test, y_physics)
    ph_rmse = float(np.sqrt(mean_squared_error(y_test, y_physics)))
    ph_r2   = r2_score(y_test, y_physics)

    mae_improvement  = (ph_mae - ml_mae) / ph_mae * 100
    rmse_improvement = (ph_rmse - ml_rmse) / ph_rmse * 100

    results = {
        "ml":   {"R2": round(ml_r2, 4), "MAE": round(ml_mae, 4), "RMSE": round(ml_rmse, 4)},
        "physics": {"R2": round(ph_r2, 4), "MAE": round(ph_mae, 4), "RMSE": round(ph_rmse, 4)},
        "improvement_pct": {"MAE": round(mae_improvement, 2), "RMSE": round(rmse_improvement, 2)},
        "deviation_stats": {
            "mean_pct": round(float(deviation.mean()), 2),
            "std_pct":  round(float(deviation.std()), 2),
            "min_pct":  round(float(deviation.min()), 2),
            "max_pct":  round(float(deviation.max()), 2),
        },
        "n_test": len(y_test),
    }

    # ── Report ─────────────────────────────────────────────────────────────────
    print("  ┌─────────────────────────────────────────────────────────┐")
    print("  │  Head-to-head: ML Regressor vs Fixed-C Physics          │")
    print("  ├──────────────────┬───────────┬───────────┬──────────────┤")
    print("  │  Metric          │  ML (RF)  │  Physics  │  ML is better│")
    print("  ├──────────────────┼───────────┼───────────┼──────────────┤")
    ml_better_r2 = "✓" if ml_r2 > ph_r2 else "✗"
    ml_better_mae = "✓" if ml_mae < ph_mae else "✗"
    ml_better_rmse = "✓" if ml_rmse < ph_rmse else "✗"
    print(f"  │  R²              │  {ml_r2:.4f}   │  {ph_r2:.4f}   │     {ml_better_r2}        │")
    print(f"  │  MAE (m³)        │  {ml_mae:.3f}   │  {ph_mae:.3f}   │  {ml_better_mae} ({mae_improvement:+.1f}%)  │")
    print(f"  │  RMSE (m³)       │  {ml_rmse:.3f}   │  {ph_rmse:.3f}   │  {ml_better_rmse} ({rmse_improvement:+.1f}%)  │")
    print("  └──────────────────┴───────────┴───────────┴──────────────┘")

    print(f"\n  Physics deviation from observation (what ML should learn):")
    print(f"    mean = {deviation.mean():.1f}%  |  std = {deviation.std():.1f}%  |  "
          f"range [{deviation.min():.1f}%, {deviation.max():.1f}%]")

    # ── Residual analysis ──────────────────────────────────────────────────────
    residuals_ml = y_ml - y_test.values
    residuals_ph = y_physics - y_test.values
    results["residual_analysis"] = {
        "ml":   {"mean": round(float(residuals_ml.mean()), 4),
                 "std":  round(float(residuals_ml.std()), 4),
                 "max_abs": round(float(np.abs(residuals_ml).max()), 4)},
        "physics": {"mean": round(float(residuals_ph.mean()), 4),
                    "std":  round(float(residuals_ph.std()), 4),
                    "max_abs": round(float(np.abs(residuals_ph).max()), 4)},
    }

    # ── Write markdown report ──────────────────────────────────────────────────
    report = f"""# ML vs Physics — Head-to-Head Validation Report

## Test Set Performance

| Metric | ML (RandomForest) | Fixed-C Physics | Improvement |
|--------|-------------------|-----------------|-------------|
| R²     | {ml_r2:.4f} | {ph_r2:.4f} | {ml_r2 - ph_r2:+.4f} |
| MAE (m³) | {ml_mae:.3f} | {ph_mae:.3f} | {mae_improvement:+.1f}% |
| RMSE (m³) | {ml_rmse:.3f} | {ph_rmse:.3f} | {rmse_improvement:+.1f}% |

- **Test set size:** {len(y_test):,} rows
- **Random seed:** {random_state}

## Why does the physics model have negative R²?

The fixed-C physics model uses `V = R×A×C×(1-FF)/1000` with a single run-off
coefficient per material. The observed values include systematic deviations from:
soil infiltration losses, roof degradation, seasonal overflow, and regional effects.
These are **intrinsic systematic errors** the physics model cannot capture — they
are what the ML regressor learns.

## Residual analysis

| | ML Residual | Physics Residual |
|-|-------------|-----------------|
| Mean | {results['residual_analysis']['ml']['mean']:.3f} m³ | {results['residual_analysis']['physics']['mean']:.3f} m³ |
| Std  | {results['residual_analysis']['ml']['std']:.3f} m³ | {results['residual_analysis']['physics']['std']:.3f} m³ |
| Max |{results['residual_analysis']['ml']['max_abs']:.3f} m³ | {results['residual_analysis']['physics']['max_abs']:.3f} m³ |

## Deviation model (what ML learns)

The deviation applied to physics to produce `observed_harvest_m3`:
- Mean: {deviation.mean():.1f}%
- Std: {deviation.std():.1f}%
- Range: [{deviation.min():.1f}%, {deviation.max():.1f}%]

This deviation captures the systematic residual that ML should learn to predict.
"""

    report_path = os.path.join(os.path.dirname(ARTIFACTS), "reports", "ml_vs_physics_report.md")
    os.makedirs(os.path.dirname(report_path), exist_ok=True)
    with open(report_path, "w", encoding="utf-8") as f:
        f.write(report)
    print(f"\n  [saved] {report_path}")

    # Save JSON
    json_path = os.path.join(ARTIFACTS, "validation_vs_physics.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2)
    print(f"  [saved] {json_path}")

    return results


def main():
    results = validate_vs_physics()
    print("\n✓ Validation complete.")
    return results


if __name__ == "__main__":
    main()
