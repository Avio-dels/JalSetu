# JalSetu — Rooftop Rainwater Harvesting Assessment (v7 + ML)

Interactive RWH tool (IS:15797:2008, IS:1172, CGWB) with an **explainable ML layer**:
Random Forest regressor (harvest volume) + Random Forest classifier (CGWB storage
tank / percolation pit / recharge trench), both explained with SHAP.

## Architecture

```
src/                       React v7 app (Vite)
  App.jsx                  physics engine + UI (4-step wizard, 6 result tabs)
  utils/generatePDF.js     jsPDF A4 report incl. ML prediction section
ml/                        Python ML framework
  config.py                domain constants (49 stations, IS:15797/CGWB tables)
  pipeline/                Objective 1 — data pipeline (steps 1–5)
    rainfall.py            real station rainfall (Open-Meteo archive, IMD fallback)
    site_generator.py      synthetic building profiles (documented distributions)
    physics.py             physics + deviation model (what ML must learn)
    labels.py              CGWB 3-class structure labels
    cleaning.py            documented cleaning (imputation, outlier, dedup, sanity)
    build_dataset.py       orchestrator → jalsetu_ml_dataset.csv (6,528 rows)
  models/                  Objectives 2–4 — training, SHAP, validation
    train_volume.py        RandomForestRegressor  → volume_regressor.joblib
    train_structure.py     RandomForestClassifier → structure_classifier.joblib
    shap_analysis.py       TreeExplainer (global + local) → SHAP CSVs
    validate_vs_physics.py ML vs fixed-C physics head-to-head report
  app.py                   Objective 5 — FastAPI backend (serves models + SHAP)
  artifacts/               trained .joblib models, eval JSONs, SHAP CSVs
  reports/                 cleaning_log.md · dataset_summary.md · ml_vs_physics_report.md
```

## How the ML layer improves the physics model

Fixed-C physics: `V = R × A × C × (1 − FF) / 1000`. It misses systematic losses from
soil infiltration, roof degradation, seasonal overflow, and regional effects. The ML
regressor takes the physics prediction as an input feature and learns that residual
with a smaller 100-tree forest: **test R² 0.995 vs physics 0.874, MAE 2.9 m³
vs 17.2 m³ (83% better)**. SHAP makes every prediction audit-able.

## Run

**1. Train / regenerate (any time):**

```
python -m ml.pipeline.build_dataset      # Objective 1 — regenerate dataset
python -m ml.models                      # Objectives 2–4 — train + SHAP + validate
```

**2. Start the ML API (needed for the ML Analysis tab + PDF ML section):**

```
python -m uvicorn ml.app:app --port 8000
```

**3. Run the web app:**

```
npm install
npm run dev        # dev server (Vite, port 5173) — app auto-calls :8000
npm run build      # production build
npm run lint       # oxlint
```

Open http://localhost:5173 → complete the 4-step wizard → **ML Analysis** tab shows
the Random Forest predictions side-by-side with physics, structure recommendations
with confidence, and a SHAP waterfall. **📄 PDF** exports the full report.

## Results

| Model | Test Metric | vs Physics baseline |
|-------|-------------|---------------------|
| Volume regressor | R² 0.995, MAE 2.9 m³ | MAE improved 82.9% (17.2 → 2.9 m³) |
| Structure classifier | Accuracy 95.0%, F1-macro 0.760 | percolation_pit F1 0.965, storage_tank F1 0.965 |
| SHAP (volume) | physics_harvest_m3 › seasonality_index › roof_age_yr | physics baseline + residual drivers |
| SHAP (structure) | soil_k_mmhr › gw_depth_m › soil_type | matches CGWB k<0.5 → storage_tank rule |

recharge_trench is a rare class (2.3%) — F1 0.35, treat its recommendation as advisory.
Class imbalance is mitigated with `class_weight='balanced'`.

## Data pipeline provenance

- **Rainfall**: real — Open-Meteo Historical Archive API, 49 pan-India stations,
  2005–2021 (816 station-years) + IMD 30-year normal fallback.
- **Runoff coefficients**: IS:15797:2008 + 5 peer-reviewed sources (`ml/config.py`).
- **Soil/groundwater/roof/demand**: documented region-weighted distributions
  (NBSS&LUP k-values, CGWB aquifer maps, IS:1172 LPCD).
- Every cleaning step (imputation, winsorizing, dedup, sanity) is logged in
  `ml/reports/cleaning_log.md`.