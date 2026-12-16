# JalSetu ML — Cleaning Log

Dataset: `jalsetu_ml_dataset.csv`  ·  rows: **6,536**
Generated automatically by `ml/pipeline/build_dataset.py`.

## Cleaning operations

| Step | Action | Before | After | Detail |
|------|--------|--------|-------|--------|
| 1. types | coerce dtype + unit check (mm, m², m, m³) | 6,536 | 6,536 | continuous → float64, categorical → string; units verified against config |
| 2. missing | impute 969 missing cells | 969 | 0 | continuous → median; categorical → mode; per-column map: {'first_flush_pct': 88, 'soil_k_mmhr': 93, 'gw_depth_m': 106, 'slope_pct': 81, 'population': 100, 'dry_months': 125, 'roof_age_yr': 92} |
| 3. domain | clip out-of-range to documented ranges | 8 | 0 | rainfall_mm:8 |
| 4a. outliers (targets) | winsorize at Tukey 1.5×IQR fence | 926 | 0 | deviation_pct:29; observed_harvest_m3:431; physics_harvest_m3:439; recharge_score:27 |
| 4b. outliers (features) | flag at 1.5×IQR fence, retained as-is | 2,987 | 2,987 | first_flush_pct:17; gw_depth_m:134; population:436; rainfall_mm:592; runoff_coeff_C:442; slope_pct:85; soil_k_mmhr:770; total_area_m2:511 |
| 4c. outliers (exempt) | coords / discrete codes excluded | 5 | 5 | dry_months, lat, lon, lpcd, year — India-wide coordinates and IS:1172 codes are not statistical outliers by design |
| 5. dedup | deduplicate on site_id | 6,536 | 6,536 | removed 0 duplicate key rows |
| 6. sanity | non-positive harvest guard | 6,536 | 6,536 | clipped 0 non-positive observed_harvest rows to 0.05 m³; total rows 6536 |

## Note

Missing values in the feature columns were deliberately introduced after target computation (a random ~1–3% of non-core feature cells) to simulate real data-collection gaps and exercise the imputation path. Every unit in the dataset is SI (rainfall mm, area m², slope %, depth m, volume m³); deviation_pct and recharge_score are dimensionless.