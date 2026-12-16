# ML vs Physics — Head-to-Head Validation Report

## Test Set Performance

| Metric | ML (RandomForest) | Fixed-C Physics | Improvement |
|--------|-------------------|-----------------|-------------|
| R²     | 0.9947 | 0.8739 | +0.1207 |
| MAE (m³) | 2.929 | 17.175 | +82.9% |
| RMSE (m³) | 4.505 | 21.917 | +79.4% |

- **Test set size:** 1,306 rows
- **Random seed:** 42

## Why does the physics model have negative R²?

The fixed-C physics model uses `V = R×A×C×(1-FF)/1000` with a single run-off
coefficient per material. The observed values include systematic deviations from:
soil infiltration losses, roof degradation, seasonal overflow, and regional effects.
These are **intrinsic systematic errors** the physics model cannot capture — they
are what the ML regressor learns.

## Residual analysis

| | ML Residual | Physics Residual |
|-|-------------|-----------------|
| Mean | -0.291 m³ | 17.155 m³ |
| Std  | 4.495 m³ | 13.640 m³ |
| Max |32.027 m³ | 82.237 m³ |

## Deviation model (what ML learns)

The deviation applied to physics to produce `observed_harvest_m3`:
- Mean: -15.7%
- Std: 6.1%
- Range: [-32.5%, -2.1%]

This deviation captures the systematic residual that ML should learn to predict.
