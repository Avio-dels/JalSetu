# JalSetu AI v7

**An Explainable Machine Learning Framework for Rooftop Rainwater Harvesting Potential Estimation and Site Suitability**

## Project Report

| Field | Detail |
|---|---|
| Report version | 2.0 — December 2026 |
| Project | JalSetu AI — Intelligent Rooftop Rainwater Harvesting Assessment & Design Platform |
| Author | Ayush Nagdive — Final Year B.E. Computer Science & Engineering |
| Institution | Prof. Ram Meghe College of Engineering, Amravati, Maharashtra |
| Programme | Bharat Water Innovation Network (Bharat WIN), Problem Statement P01, Ministry of Jal Shakti |
| Live application | https://jal-setu-puce.vercel.app/ |
| Repository state | main @ 7f6b645 — December 2026 |
| Model version | rf-v7 |
| Report basis | Source code, 6,536-row dataset, trained artifacts, and automated test runs in this repository |

| Metric | Value |
|---|---|
| Volume model test R² | **0.9947** |
| Test MAE (83% better than physics) | **2.93 m³** |
| Structure classification accuracy | **95.0%** |
| Frontend + backend tests passing | **32 + 19** |

---

## Contents

| Section | What it covers |
|---|---|
| 1. Executive Summary | Context, headline results, deliverables, readiness |
| 2. Problem Statement and Motivation | The access-to-expertise gap, why ML, why explainability |
| 3. Objectives, Scope and Success Criteria | Five project objectives plus operational hardening |
| 4. System Architecture | Research pipeline, serving layer, React client, request flow |
| 5. Hydrological and Engineering Methodology | Runoff, water balance, tank sizing, recharge, district inputs |
| 6. Dataset and Data Pipeline | Provenance, generation, cleaning, distributions |
| 7. Machine Learning Models | Preprocessing, physics-augmented regressor, classifier |
| 8. Results | Regression, classification, SHAP, ML vs physics |
| 9. Explainability and Product Integration | Plain-language UI, district-aware inputs, PDF |
| 10. Backend Engineering and Hardening | Endpoints, validation, rate limits, cache, logs, CORS |
| 11. Testing, CI and Quality Assurance | Vitest, pytest, lint, build, GitHub Actions |
| 12. Validation | Published BAMU Osmanabad benchmark and district-input impact |
| 13. Deployment and Operation | Local setup, Render split deployment, environment variables |
| 14. Limitations and Risk Assessment | Data provenance, rare class, field validation |
| 15. Roadmap and Future Work | SoilGrids, groundwater expansion, database, pilots |
| 16. Conclusion | What the project demonstrates and why it matters |
| References | Standards, government guidance and peer-reviewed sources |
| Appendix A — ML API Reference | Request/response contract and field bounds |
| Appendix B — Environment and Versions | Runtime versions, artifacts, checksums |
| Appendix C — Repository Structure | Where each component lives |

---

## 1. Executive Summary

JalSetu AI is a field-deployable web platform that turns a rooftop, a location, and an occupant count into a standards-compliant rooftop rainwater harvesting (RWH) design in minutes. It combines a transparent monthly water-balance engine with two Random Forest models and SHAP explanations, served through an optional FastAPI microservice. The browser application remains fully usable when the ML service is offline.

This report documents the current v7 system end to end: the hydrological engine, the reproducible pan-India training pipeline, the physics-augmented volume regressor, the structure classifier, the SHAP explainability layer, the hardened API, the React application, and the automated test and CI infrastructure. All metrics in this report were read from the trained artifacts and test runs in the repository at commit 7f6b645.

### 1.1 Headline results

- **Volume regressor** — test R² 0.9947, MAE 2.93 m³, RMSE 4.50 m³, MAPE 3.55%; 5-fold CV R² 0.9948 ± 0.0005. MAE is **82.95% lower** than the fixed-C physics baseline (17.18 → 2.93 m³).
- **Structure classifier** — 95.0% test accuracy, weighted F1 0.951, macro F1 0.760. The two majority classes reach F1 0.965; the 2.3% recharge-trench class reaches F1 0.349 and is surfaced as advisory.
- **Explainability** — the volume model is intentionally physics-augmented, so `physics_harvest_m3` dominates attribution. The strongest non-physics drivers are `seasonality_index` and `roof_age_yr`; the classifier is driven by `soil_k_mmhr`, `gw_depth_m`, `rainfall_mm`, `seasonality_index`, and `slope_pct`.
- **Site-aware inputs** — the web app now sends each district's observed mean monsoon seasonality (from the training data) and a user-entered roof age, instead of one global constant and a hardcoded age. Monthly water balance also uses the district's regional rainfall regime.
- **Operational hardening** — startup model preload, liveness/readiness separation, SHA-256 artifact verification, strict enum validation, per-IP rate limiting, LRU prediction caching, structured JSON logs with request IDs, and an explicit CORS allow-list.
- **Quality gates** — 32 frontend tests (Vitest) and 19 backend tests (pytest) pass; lint and production build pass; GitHub Actions runs both suites on every push and pull request.

### 1.2 Deliverables

**Table 1.1 — Project deliverables and status.**

| Deliverable | Status | Location |
|---|---|---|
| Reproducible dataset pipeline | Complete | `ml/pipeline/` |
| Volume regressor + structure classifier | Complete | `ml/models/`, `ml/artifacts/` |
| Global and local SHAP explanations | Complete | `ml/models/shap_analysis.py`, `shap_summary.json` |
| FastAPI inference service | Complete and hardened | `ml/app.py` |
| React assessment and design application | Complete | `src/` |
| PDF engineering report | Complete | `src/utils/generatePDF.js` |
| Automated tests and CI | Complete | `tests/`, `src/**/*.test.*`, `.github/workflows/ci.yml` |
| Deployment configuration | Complete | Render / Vercel split, documented in README |

### 1.3 Readiness statement

The system is ready for demonstration, coursework evaluation, and controlled field pilots. It is not yet a substitute for a site survey or a licensed engineer's design. The remaining gaps are independent longitudinal validation, a larger groundwater database, and field measurement of roof-specific losses — all listed in the roadmap rather than hidden in the results.

## 2. Problem Statement and Motivation

### 2.1 The access-to-expertise gap

India's water challenge is not only a supply problem; it is also an access-to-expertise problem. A household in Osmanabad, Marathwada, receives roughly 787 mm of rain per year, about 82% of it within a 90-day monsoon window. For the remaining nine months, that household depends on a groundwater table that has fallen by several metres over two decades. Rooftop rainwater harvesting can bridge that gap, but a site-specific assessment traditionally requires a civil engineer, a soil investigation, CGWB groundwater reports, and two to four weeks of calculation costing between ₹15,000 and ₹50,000.

That cost and delay exclude exactly the users who would benefit most: individual households, village schools, primary health centres, and gram panchayats. JalSetu AI was built to remove that barrier by encoding the standard engineering method, the district data, and the design logic into a guided web application that works on a phone in the field.

### 2.2 Two planning questions

1. **How much water can this rooftop harvest in a normal year?** This is a volumetric estimate: rainfall × area × runoff coefficient, adjusted for first-flush losses, roof condition, and seasonal overflow.
2. **Which structure should be built — storage tank, percolation pit, or recharge trench?** This is a suitability decision driven by soil infiltration, groundwater depth, slope, and rainfall.

JalSetu answers both, then goes further: it sizes the tank by two independent methods, calculates water saving efficiency and supply reliability, sizes the downpipe, and produces a downloadable engineering report.

### 2.3 Why machine learning

The classic IS:15797 formula, V = R × A × C × (1 − FF) / 1000, assigns one fixed runoff coefficient per roof material. Real harvest volumes deviate systematically from that estimate because of soil infiltration losses, roof degradation with age, seasonal overflow, and regional rainfall behaviour. These are not random errors; they are structured residuals. A Random Forest trained on the observed outcome distribution can learn them, provided the physics estimate is supplied as a feature so the model learns the residual rather than re-deriving the whole volume.

The current model does exactly that. The physics estimate is an input feature, and the forest learns the correction. This is why a 100-tree forest now outperforms the earlier 300-tree model: the learning problem is simpler and better posed.

### 2.4 Why explainability

Engineering and civic decisions must be traceable. A black-box number is difficult to defend in a gram panchayat meeting or a municipal review. SHAP (SHapley Additive exPlanations) gives every prediction a per-feature attribution, so a user can see why a percolation pit was recommended for a sandy, sloping site, or why a storage tank was preferred on black cotton soil with a deep water table. The application presents these attributions in plain language first, with the technical waterfall available for engineers.

## 3. Objectives, Scope and Success Criteria

The work was organised into five research and integration objectives, plus one operational objective added during hardening. All six are complete.

1. **Objective 1 — Dataset.** Build a reproducible, documented dataset of rooftop, soil, hydrology, demand, and outcome attributes.
2. **Objective 2 — Volume regression.** Train a Random Forest regressor to predict annual harvestable runoff (`observed_harvest_m3`).
3. **Objective 3 — Structure classification.** Train a Random Forest classifier to recommend the CGWB structure label (`storage_tank`, `percolation_pit`, or `recharge_trench`).
4. **Objective 4 — Explainability.** Produce global and local SHAP explanations for both models and persist them as artifacts.
5. **Objective 5 — Integration.** Integrate both models into the JalSetu web application with SHAP visualisations, a plain-language analysis tab, and PDF export.
6. **Objective 6 — Operational hardening.** Make the service safe to expose: readiness checks, validation, rate limits, caching, observability, CORS, and automated tests.

**Table 3.1 — Success criteria and achieved values.**

| Criterion | Target | Achieved | Verdict |
|---|---|---|---|
| Volume MAE vs fixed-C physics | Beat 17.18 m³ | 2.93 m³ (82.95% better) | Exceeded |
| Volume generalisation | Stable train/test | R² 0.9979 train / 0.9947 test | Exceeded |
| Structure accuracy | ≥ 90% on majority classes | 95.0% overall; 0.965 F1 on both majority classes | Met |
| Minority-class honesty | Report macro-F1 | Macro-F1 0.760; trench F1 0.349 flagged advisory | Met |
| Explainability | Global + local SHAP | Both, persisted and rendered in UI/PDF | Met |
| API operability | Health, validation, limits | Liveness/readiness, enums, 429, cache, logs | Met |
| Automated verification | Frontend + backend + CI | 32 + 19 tests; lint/build green; CI workflow | Met |

### 3.1 Scope

In scope: the assessment engine, the ML pipeline and service, the web client, PDF export, PWA shell, tests, CI, and deployment configuration. Out of scope for this version: measured field validation, a production PostgreSQL assessment database, satellite roof extraction, and municipal-scale batch processing. These are roadmap items, not claims of the current system.

## 4. System Architecture

The system is deliberately split into three layers so that the assessment engine can run entirely in the browser while the ML layer remains optional and independently deployable.

```
Browser — React 19 + Vite 8
  ├─ 4-step assessment wizard (location → roof → demand → subsurface)
  ├─ Hydrological engine (pure JavaScript, runs offline)
  ├─ 7-tab results dashboard + charts + PDF export
  └─ ML client: timeout, single retry, abort stale requests, status pill
        │  HTTPS / JSON
        ▼
FastAPI ML service — Python 3.11
  ├─ GET  /health          liveness (always 200)
  ├─ GET  /api/health      readiness (503 until models load)
  ├─ POST /api/predict     volume + structure + SHAP + physics comparison
  ├─ Pydantic validation, per-IP rate limit, LRU cache, JSON logs
  ├─ RandomForest volume regressor + RandomForest structure classifier
  └─ SHAP TreeExplainer (global artifacts + local waterfall)
        ▲
        │  joblib artifacts + manifest.json
Python research pipeline
  rainfall → site generation → physics/deviation → labels → cleaning
           → training → SHAP → validation → reports
```

**Table 4.1 — Component responsibilities.**

| Layer | Technology | Responsibility |
|---|---|---|
| Research / training | Python 3.10+, pandas, scikit-learn, SHAP | Dataset construction, training, cross-validation, SHAP artifacts, benchmark reports |
| Serving API | FastAPI, uvicorn, joblib, Pydantic | Validated inference, rate limiting, caching, readiness, structured logs |
| Presentation | React 19, Vite 8, Recharts, Leaflet, jsPDF | Guided assessment, hydrological engine, charts, ML tab, PDF, PWA |
| Artifacts | joblib + JSON + CSV | Versioned models, evaluation metrics, SHAP summaries, checksums |
| Quality | Vitest, pytest, oxlint, GitHub Actions | Unit/component/API tests, lint, production build, CI |

### 4.1 Request flow

1. The user enters location, roof geometry, demand, soil, and slope. The browser computes runoff, tank size, reliability, and recharge suitability locally.
2. Once all four steps are valid, the ML client builds a typed payload. It includes the physics estimate, the district's seasonality index, and the user-entered roof age.
3. The client aborts any stale in-flight request, then posts to `/api/predict` with a timeout and at most one retry on network errors, HTTP 429, or 5xx responses.
4. The API validates the payload, checks the LRU cache, runs both models, computes local SHAP values, and returns the prediction, probabilities, physics comparison, and explanation.
5. The Results panel renders the ML Analysis tab. If the service is unavailable, the hydrological results remain fully usable and the tab shows setup guidance instead of an error wall.

### 4.2 Why the ML layer is optional

The core value of JalSetu is the engineering calculation, and that calculation must work in a field with poor connectivity. The ML service adds a learned correction and an explainable second opinion, but it is not on the critical path. This separation also keeps the deployment simple: the frontend is a static site, and the ML service is a separate Python web service that can be scaled or stopped independently.

## 5. Hydrological and Engineering Methodology

### 5.1 Runoff potential

The engine implements the IS:15797 potential and applies a first-flush deduction before the water enters storage.

```
Q = P × A × C ÷ 1000
Q_effective = Q × (1 − FF%)

Q  = runoff yield (m³)
P  = annual or monthly rainfall (mm)
A  = roof catchment area (m²)
C  = material runoff coefficient (0–1)
FF = first-flush fraction discarded
```

Each roof block carries its own material coefficient. The engine computes a weighted C across blocks, so a site with an RCC roof and a metal shed is handled correctly rather than approximated by a single material.

**Table 5.1 — Runoff coefficients used by both the physics engine and the ML feature builder.**

| Roof material | C | Source |
|---|---|---|
| RCC / Concrete (Inclined) | 0.90 | IS:15797 / Patil 2023 |
| Metal Sheet / GI | 0.90 | Akhtar 2023 |
| Asbestos / AC Sheet | 0.85 | Hari 2019 |
| Mangalore / Clay Tile | 0.85 | Meenakshi 2022 |
| RCC / Concrete (Flat) | 0.80 | IS:15797 |
| Asphalt Sheet | 0.70 | Villar-Navascués 2020 |
| Gravel Roof | 0.62 | Farreny et al. 2011 |
| Thatch / Non-cemented | 0.50 | Singh & Turkiya 2017 |

### 5.2 Monthly water balance

Annual averages hide the failure mode that matters: a tank sized on an annual total can run dry during a three-month spell. JalSetu therefore simulates storage month by month.

```
S(t) = min( max( S(t−1) + Q(t) − D(t), 0 ), Capacity )

S(t)     = storage at the end of month t (m³)
Q(t)     = runoff inflow in month t (m³)
D(t)     = water demand in month t (m³)
Capacity = usable tank volume (m³)
```

Storage cannot go negative (unmet demand is lost) and cannot exceed capacity (overflow is discarded). The monthly inflow distribution is not a single global curve: it is selected from the district's regional monsoon regime. Pune, for example, uses the west Maharashtra regime, which places more rain in June than the Marathwada regime.

### 5.3 Demand, efficiency and reliability

Daily demand is population × LPCD, with LPCD taken from IS:1172 building-type norms. The engine reports annual demand, supply ratio, Water Saving Efficiency (WSE), and reliability.

```
WSE (%) = (Σ monthly demand met by harvest ÷ Σ annual demand) × 100
Reliability = months per year in which supply meets demand
```

WSE ≥ 60% is rated Excellent, 35–60% Good, and below 35% needs supplementary supply. The non-potable split (flushing, cleaning, gardening) is tracked separately so the user can see how much of the harvested water displaces potable use.

### 5.4 Tank sizing

Two independent methods are computed and the larger result is adopted. This avoids the common failure of a ratio-based tank that is too small for the dry season.

```
Ratio method:      V_ratio = f(annual runoff ÷ annual demand)
Dry-period method: V_dry   = t × n × q × 0.4

t = dry months per year
n = number of occupants
q = daily demand per person (m³)
```

The engine applies a 5 m³ minimum, then derives practical dimensions, freeboard, filter-bed area, and downpipe diameter. Downpipe sizing uses Manning's equation with n = 0.01 for smooth PVC.

### 5.5 Recharge suitability

A composite 0–100 score combines groundwater depth, soil hydraulic conductivity, rainfall adequacy, and slope. The score drives a CGWB-style structure recommendation: storage tank, percolation pit, recharge trench, or storage-only.

**Table 5.2 — Recharge suitability weights.**

| Parameter | Weight | Data source |
|---|---|---|
| Groundwater table depth | 40% | CGWB district reports / built-in lookup |
| Soil hydraulic conductivity | 30% | NBSS&LUP / SoilGrids (manual entry supported) |
| Annual rainfall adequacy | 20% | Open-Meteo / district normal |
| Site slope | 10% | Manual entry |

### 5.6 District-aware seasonality and roof age

Earlier versions sent a single global seasonality index (the Marathwada default) and a fixed 15-year roof age to the ML service. That made every district look like Amravati and every roof look fifteen years old. The current version corrects both.

The frontend carries a district profile table with the observed mean seasonality index from the training rows, plus the regional monthly rainfall regime. The ML payload uses the district value; the monthly water balance uses the district regime. The user also enters roof age in Step 2, which is persisted locally and sent as `roof_age_yr`.

**Table 5.3 — District profiles used by the frontend (observed mean seasonality from training rows).**

| District | Rainfall region | Seasonality index |
|---|---|---|
| Amravati | marathwada | 0.7942 |
| Aurangabad | marathwada | 0.7537 |
| Chandrapur | marathwada | 0.7775 |
| Latur | marathwada | 0.7069 |
| Nagpur | marathwada | 0.7988 |
| Nanded | marathwada | 0.7579 |
| Osmanabad | marathwada | 0.7028 |
| Pune | west_maharashtra | 0.7262 |
| Wardha | marathwada | 0.7951 |
| Yavatmal | marathwada | 0.7806 |
| Custom / unknown | marathwada (fallback) | 0.700 (derived fallback) |

The fallback is the top-three-month concentration of the Marathwada regime (0.700). The API keeps a default of 0.71 for direct callers that omit the field, so existing integrations remain valid.

## 6. Dataset and Data Pipeline

### 6.1 Provenance

The dataset combines real rainfall with documented, region-weighted synthetic building attributes. This is a deliberate design choice: no public Indian rooftop-harvest outcome dataset exists at the required scale, so the outcome is generated from a transparent physics-plus-deviation model and the rainfall driver is kept real.

**Table 6.1 — Data sources.**

| Source | Used for | Provenance |
|---|---|---|
| Open-Meteo Historical Archive | Daily rainfall, annual totals, seasonality | 49 stations, 816 station-years, 2005–2021; IMD normal fallback |
| IS:15797:2008 | Runoff coefficients, first-flush guidance, tank sizing | Bureau of Indian Standards |
| CGWB (2013) and district aquifer maps | Infiltration classes, groundwater depth, structure rules | Central Ground Water Board |
| IS:1172:1993 | LPCD and building-type demand | Bureau of Indian Standards |
| NBSS&LUP / SoilGrids | Soil classes and hydraulic conductivity | National soil survey / ISRIC |
| Synthetic distributions | Roof material, age, area, population, slope | Region-weighted, documented in `ml/config.py` |

### 6.2 Scale

- **6,536 rows** in the cleaned dataset (building × station-year).
- **6,528 rows** with real rainfall; the 8 IMD-normal fallback rows (year 0) are dropped before training.
- **49 stations** across **23 states** and **8 climate regions**.
- **Train/test split:** 5,222 / 1,306 rows, stratified by structure label, random seed 42.
- **Features:** 12 numeric + 3 categorical. One-hot encoding produces 21 categorical columns, for 33 classifier features; the volume model adds `physics_harvest_m3` for 34 features.

### 6.3 Pipeline

**Table 6.2 — Data pipeline stages.**

| Stage | What happens | Output |
|---|---|---|
| 1. Rainfall | Fetch daily archives, compute annual rainfall and seasonality; cache to CSV; fall back to IMD normals | Station-year rainfall table |
| 2. Site generation | Draw 8 building profiles per station-year from region-weighted distributions | Building × station-year rows |
| 3. Physics + deviation | Compute physics harvest, then apply soil, roof-age, seasonal-overflow, regional, and noise terms | `physics_harvest_m3`, `observed_harvest_m3` |
| 4. Labels | Apply CGWB structure rules with a 5% boundary flip to simulate ambiguity | `structure_label` |
| 5. Cleaning | Coerce types, impute, clip, winsorize, deduplicate, sanity-check; log every action | `jalsetu_ml_dataset.csv` + cleaning log |

### 6.4 Cleaning

Every transformation is recorded in `ml/reports/cleaning_log.md`. The cleaning pass is intentionally conservative: it protects the target from extreme values but retains bounded feature outliers because they represent real site diversity.

**Table 6.3 — Cleaning operations.**

| Step | Action | Effect |
|---|---|---|
| 1. Types | Coerce dtypes; verify units (mm, m², m, m³) | 6,536 rows typed |
| 2. Missing | Median for continuous, mode for categorical | 969 cells imputed → 0 |
| 3. Domain | Clip to documented ranges | 8 rainfall values clipped → 0 |
| 4a. Target outliers | Winsorize at Tukey 1.5 × IQR | 926 values winsorized → 0 |
| 4b. Feature outliers | Flag at fence, retain as-is | 2,987 flagged, retained |
| 4c. Exempt | Coordinates, years, discrete IS codes | 5 columns exempt |
| 5. Deduplicate | Drop duplicate `site_id` keys | 0 removed |
| 6. Sanity | Clip non-positive harvests to 0.05 m³ | 0 clipped |

### 6.5 Feature distributions

**Table 6.4 — Numeric feature distributions after cleaning.**

| Feature | Mean | Std | Min | Median | Max |
|---|---|---|---|---|---|
| rainfall_mm | 1311.88 | 734.34 | 150.00 | 1098.20 | 5106.80 |
| seasonality_index | 0.71 | 0.13 | 0.33 | 0.72 | 1.00 |
| total_area_m2 | 126.27 | 81.75 | 23.00 | 108.20 | 714.70 |
| runoff_coeff_C | 0.81 | 0.08 | 0.50 | 0.80 | 0.90 |
| first_flush_pct | 12.17 | 1.53 | 7.00 | 12.40 | 14.90 |
| soil_k_mmhr | 1.80 | 2.94 | 0.01 | 0.69 | 15.00 |
| gw_depth_m | 9.77 | 3.95 | 3.00 | 9.10 | 32.10 |
| slope_pct | 4.01 | 2.47 | 0.10 | 3.60 | 12.40 |
| population | 19.69 | 21.70 | 2.00 | 14.00 | 194.00 |
| lpcd | 118.24 | 67.55 | 30.00 | 135.00 | 340.00 |
| dry_months | 6.08 | 1.94 | 1.00 | 6.00 | 10.00 |
| roof_age_yr | 17.04 | 10.34 | 0.04 | 16.74 | 34.93 |
| physics_harvest_m3 | 106.89 | 71.81 | 2.90 | 85.43 | 275.20 |
| observed_harvest_m3 | 89.81 | 60.96 | 2.08 | 70.75 | 232.01 |
| recharge_score | 59.12 | 11.54 | 27.50 | 60.00 | 87.50 |

**Table 6.5 — Categorical levels and target balance.**

| Column | Levels / distribution |
|---|---|
| district | 49 |
| state | 23 |
| region | 8 |
| roof_material | 8 |
| soil_type | 7 |
| building_type | 6 |
| structure_label (target) | percolation_pit 53.1% · storage_tank 44.6% · recharge_trench 2.3% |
| rain_source | 2 |

## 7. Machine Learning Models

### 7.1 Preprocessing

A shared `ColumnTransformer` passes the 12 numeric features through unchanged and one-hot encodes the three categorical features. Numeric features are left raw because tree models do not need scaling and raw values keep SHAP attributions interpretable. The encoded feature names are resolved programmatically from the fitted preprocessor, so SHAP labels can never drift from the model.

Both models use the same 80/20 stratified split and the same random seed (42). The split is stratified on the structure label, which keeps the rare trench class represented in both partitions.

**Table 7.1 — Model configuration.**

| Setting | Volume regressor | Structure classifier |
|---|---|---|
| Algorithm | RandomForestRegressor | RandomForestClassifier |
| Trees | 100 | 100 |
| Max depth | None (fully grown) | None (fully grown) |
| Min samples per leaf | 5 | 5 |
| Class weighting | n/a | `class_weight='balanced'` |
| Target | `observed_harvest_m3` | `structure_label` |
| Extra input feature | `physics_harvest_m3` | none |
| Train / test | 5,222 / 1,306 | 5,222 / 1,306 |
| Random seed | 42 | 42 |

### 7.2 Physics-augmented volume regressor

The regressor receives the IS:15797 physics estimate as an input feature. Because the generated outcome is physics × a systematic deviation, the forest can learn the correction directly. This is a deliberate hybrid design, not a leakage shortcut: the physics estimate is always available at inference time and is computed from the same user inputs.

The approach cuts test MAE by about a third compared with the earlier 300-tree model (4.38 → 2.93 m³) and allows a smaller forest with a smaller artifact. It also makes the SHAP story clearer: the physics feature carries the bulk of the volume, while seasonality and roof age carry the site-specific correction.

### 7.3 Structure classifier

The classifier predicts one of three CGWB-style labels. The training set is imbalanced: percolation pits are 53.1%, storage tanks 44.6%, and recharge trenches only 2.3%. Balanced class weights compensate for the minority class, but they do not manufacture information that is not there. The report therefore presents both overall accuracy and macro-F1, and the UI labels trench recommendations as advisory.

Class labels are read from the fitted model's `classes_` array rather than hardcoded. This avoids a subtle alignment bug: the classifier's internal class order is not alphabetical, so hardcoded label lists can silently swap predictions.

## 8. Results

### 8.1 Volume regression

**Table 8.1 — Volume regressor performance.**

| Split / metric | R² | MAE (m³) | RMSE (m³) | MAPE | n |
|---|---|---|---|---|---|
| Train | 0.9979 | 1.794 | 2.7716 | 2.34% | 5,222 |
| Test | 0.9947 | 2.9287 | 4.5049 | 3.55% | 1,306 |
| 5-fold CV | 0.9948 ± 0.0005 | — | — | — | 5,222 |
| Physics baseline | 0.8739 | 17.1754 | 21.9174 | — | 1,306 |

The train/test gap is small and the cross-validation standard deviation is 0.0005, which indicates a stable fit rather than a lucky split. The model is not overfitting in any practical sense: the test MAE is under 3 m³ on a target whose mean is about 90 m³.

**Table 8.2 — Volume feature importance (mean decrease in impurity, top 10).**

| Rank | Feature | Importance |
|---|---|---|
| 1 | physics_harvest_m3 | 0.990425 |
| 2 | seasonality_index | 0.003656 |
| 3 | roof_age_yr | 0.003439 |
| 4 | soil_k_mmhr | 0.000979 |
| 5 | rainfall_mm | 0.000228 |
| 6 | slope_pct | 0.000191 |
| 7 | first_flush_pct | 0.000183 |
| 8 | total_area_m2 | 0.000169 |
| 9 | gw_depth_m | 0.000168 |
| 10 | population | 0.000155 |

The dominance of the physics feature is expected by design. The meaningful result is the ordering of the correction terms: seasonality and roof age are the two strongest non-physics drivers, which validates the decision to make both site-specific in the frontend.

**Table 8.3 — Volume SHAP attributions (mean |SHAP|, m³, 200 test samples).**

| Rank | Feature | Mean \|SHAP\| |
|---|---|---|
| 1 | physics_harvest_m3 | 46.6431 |
| 2 | seasonality_index | 2.6307 |
| 3 | roof_age_yr | 2.1692 |
| 4 | soil_k_mmhr | 0.6327 |
| 5 | rainfall_mm | 0.1396 |
| 6 | dry_months | 0.0898 |
| 7 | total_area_m2 | 0.0825 |
| 8 | slope_pct | 0.0753 |
| 9 | first_flush_pct | 0.0643 |
| 10 | population | 0.0525 |

### 8.2 Structure classification

**Table 8.4 — Structure classifier headline metrics.**

| Metric | Test value |
|---|---|
| Accuracy | 95.02% |
| F1 — weighted | 0.9509 |
| F1 — macro | 0.7598 |
| Precision — macro | 0.7557 |
| Recall — macro | 0.7645 |
| 5-fold CV F1-macro | 0.7170 ± 0.0124 |
| Train accuracy | 97.05% |

**Table 8.5 — Per-class performance.**

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| percolation_pit | 0.9600 | 0.9697 | 0.9648 | 693 |
| storage_tank | 0.9738 | 0.9571 | 0.9654 | 583 |
| recharge_trench | 0.3333 | 0.3667 | 0.3492 | 30 |

**Table 8.6 — Test confusion matrix (rows = true, columns = predicted).**

| True class | Pred. pit | Pred. tank | Pred. trench |
|---|---|---|---|
| percolation_pit | 672 | 7 | 14 |
| storage_tank | 17 | 558 | 8 |
| recharge_trench | 11 | 8 | 11 |

The two majority classes are almost perfectly separable: only 7 pit rows become tanks and 17 tank rows become pits. The trench class is genuinely difficult. It has 30 test samples, and the classifier recovers 11 of them; macro-F1 is therefore dominated by a class that represents 2.3% of the data. The correct engineering response is to report this honestly and treat trench output as advisory, which the application does.

**Table 8.7 — Structure feature importance (mean decrease in impurity, top 10).**

| Rank | Feature | Importance |
|---|---|---|
| 1 | soil_k_mmhr | 0.243187 |
| 2 | gw_depth_m | 0.093359 |
| 3 | rainfall_mm | 0.076586 |
| 4 | seasonality_index | 0.075526 |
| 5 | slope_pct | 0.071980 |
| 6 | first_flush_pct | 0.051030 |
| 7 | total_area_m2 | 0.050693 |
| 8 | population | 0.044835 |
| 9 | roof_age_yr | 0.041135 |
| 10 | soil_type_Black Cotton Soil | 0.039858 |

**Table 8.8 — Structure SHAP attributions (mean |SHAP|, log-odds, 200 test samples).**

| Rank | Feature | Mean \|SHAP\| |
|---|---|---|
| 1 | soil_k_mmhr | 0.157127 |
| 2 | gw_depth_m | 0.034795 |
| 3 | soil_type_Black Cotton Soil | 0.034130 |
| 4 | slope_pct | 0.024014 |
| 5 | seasonality_index | 0.023208 |
| 6 | rainfall_mm | 0.022973 |
| 7 | soil_type_Clay (Low) | 0.019666 |
| 8 | soil_type_Laterite | 0.016867 |
| 9 | total_area_m2 | 0.016678 |
| 10 | first_flush_pct | 0.016638 |

The structure ranking matches hydrological intuition: infiltration capacity is by far the strongest driver, followed by groundwater depth, rainfall and seasonality, and slope. Three soil-type indicators appear in the top ten, which is consistent with the CGWB rules.

### 8.3 Physics vs machine learning

**Table 8.9 — Head-to-head on the same 1,306-row test set.**

| Metric | ML Random Forest | Fixed-C physics | Improvement |
|---|---|---|---|
| R² | 0.9947 | 0.8739 | +0.1208 |
| MAE (m³) | 2.9287 | 17.1754 | 82.95% lower |
| RMSE (m³) | 4.5049 | 21.9174 | 79.45% lower |

**Table 8.10 — Residual analysis.**

| Residual | ML | Physics |
|---|---|---|
| Mean | −0.291 m³ | 17.156 m³ |
| Standard deviation | 4.496 m³ | 13.640 m³ |
| Maximum absolute error | 32.027 m³ | 82.237 m³ |

The ML residual is essentially zero-mean and roughly one-third the spread of the physics residual. The deviation model that creates the observed target has mean −15.72%, standard deviation 6.11%, and range [−32.47%, −2.05%]; the forest recovers that structure rather than memorising noise.

A fair reading is that the ML model is excellent at reproducing the documented deviation model, not that it has discovered a universal law of rooftop harvesting. The honest claim is narrower and still valuable: within the generated outcome distribution, the hybrid model is dramatically more accurate than fixed-C physics, and its corrections are explainable.

## 9. Explainability and Product Integration

### 9.1 SHAP in the product

SHAP is computed with `TreeExplainer` on both fitted forests. Global attributions are persisted as CSV and JSON artifacts for reporting. Local attributions are computed per request: the volume waterfall returns the top 20 features by absolute SHAP value, and the optional structure explanation returns the top 12 features per class.

The UI does not lead with a waterfall. It leads with a plain-language sentence: how the ML estimate compares with the physics estimate, which district monsoon pattern and roof age were used, and which structure is recommended with what confidence. The technical SHAP bars and the full feature table sit behind a disclosure for engineers. This matches the project's goal of making the result usable by a non-specialist without hiding the evidence.

### 9.2 Site-aware ML inputs

The most important integration change in this version is that the ML inputs now describe the actual site. The frontend sends the district's observed mean seasonality index and the user-entered roof age. The monthly water balance uses the district's regional rainfall regime.

**Table 9.1 — Effect of site-aware inputs on the default sample site.**

| Scenario | Seasonality | Roof age | ML volume | Change |
|---|---|---|---|---|
| Legacy defaults | 0.700 | 15 years | 97.1 m³ | — |
| Amravati observed seasonality | 0.7942 | 15 years | 90.1 m³ | −7.0 m³ (−7.2%) |
| Amravati + older roof | 0.7942 | 28 years | 86.1 m³ | −11.0 m³ (−11.3%) |

The direction is intuitive: a more monsoon-concentrated district produces more seasonal overflow, and an older roof loses more water to cracks and surface wear. The model now reflects both, rather than applying the same correction everywhere.

### 9.3 Application features

- **Four-step guided workflow** — location and rainfall, roof blocks and roof age, demand, subsurface conditions.
- **Multi-block roof input** — each block has its own dimensions and material; the engine computes weighted C and total area.
- **District lookup** — 10 Maharashtra districts plus a custom option, with rainfall, groundwater depth, aquifer type, and recharge class.
- **Interactive map picker** — search, pincode lookup, or click a point to fetch 30-year rainfall from Open-Meteo (lazy-loaded).
- **Monthly charts** — runoff distribution and water-balance simulation, with a monthly balance table.
- **Seven-tab results panel** — Overview, Charts, Design, Recharge, ML Analysis, Summary, References.
- **ML Analysis tab** — side-by-side ML vs physics, structure confidence, plain-language explanation, and SHAP drivers.
- **Exports** — copy summary, structured JSON, and a multi-page A4 PDF with design calculations and the ML section.
- **PWA and local auto-save** — installable shell and persisted inputs, so a field visit survives a page reload.
- **Graceful degradation** — the header shows AI Online / Checking AI… / AI Offline / AI Idle; the assessment never depends on the API.

### 9.4 Request safety

The ML client is intentionally conservative. It uses `AbortController` to cancel stale requests when inputs change, applies a timeout, retries at most once on network errors, HTTP 429, or 5xx, and never retries a 4xx validation error. A 4xx response still marks the service as reachable, because the problem is the request, not the connection. These choices prevent duplicate predictions and avoid hammering a rate-limited service.

## 10. Backend Engineering and Hardening

### 10.1 Endpoints

**Table 10.1 — ML API endpoints.**

| Method | Endpoint | Purpose | Behaviour |
|---|---|---|---|
| GET | /health | Liveness | Always 200; does not touch model artifacts |
| GET | /api/health | Readiness | 503 until models load; reports version, checksums, cache, rate limit |
| POST | /api/predict | Inference | Volume, structure, physics comparison, SHAP; validated, rate-limited, cached |

### 10.2 Hardening measures

**Table 10.2 — Operational concerns and implementations.**

| Concern | Implementation |
|---|---|
| Cold-start latency | Models preloaded in the FastAPI lifespan; readiness reflects actual load state |
| Missing artifacts | Startup logs the error instead of crashing; `/api/health` returns 503 with the reason |
| Artifact integrity | SHA-256 checksums from `manifest.json` verified on load; reported in readiness |
| Input safety | Pydantic `Literal` enums for categoricals; `extra='forbid'`; numeric bounds on every field |
| Abuse | Thread-safe sliding-window rate limiter per client IP (default 60/min); 429 + `Retry-After` |
| Repeated work | Thread-safe LRU cache for complete responses (default 256); `X-Cache: HIT/MISS` |
| Observability | Structured JSON logs; `X-Request-ID` and `X-Response-Time-Ms` on every response |
| Browser access | Explicit CORS allow-list from `ALLOWED_ORIGINS`; localhost dev origins always allowed |
| Model provenance | `MODEL_VERSION = rf-v7`; manifest records artifact hashes, sizes, dataset hash, feature lists |

### 10.3 Validation and limits

Categorical inputs are pinned to the exact levels seen during training. This catches the common failure mode where a UI label drifts from the encoder's vocabulary and the model silently ignores the feature. Numeric bounds are generous enough for civic-scale and coastal-monsoon inputs: rainfall up to 12,000 mm, area up to 250,000 m², population up to 500,000, groundwater depth up to 300 m.

The API computes the physics baseline server-side when the client omits `physics_harvest_m3`, so a direct caller cannot accidentally supply an inconsistent comparison. If the client does supply it, the value is used and echoed in the comparison.

### 10.4 Caching and rate limiting

The prediction cache key is the full numeric vector, categorical tuple, optional physics value, and the structure-SHAP toggle. Identical requests return the stored response with `X-Cache: HIT`, which matters because the UI can re-render without changing inputs. The rate limiter uses a monotonic sliding window and cleans stale IP entries when the table grows beyond 10,000 keys.

Both structures are in-memory and per-process. That is appropriate for a single Render instance, but a multi-replica deployment would need a shared store (Redis) for consistent limits and cache hits. This is documented as a limitation rather than presented as a solved problem.

### 10.5 CORS and deployment configuration

CORS is explicit. The service always allows the local Vite and preview origins on `localhost` and `127.0.0.1` ports 3000, 4173, and 5173. Hosted frontends must be listed in `ALLOWED_ORIGINS`; wildcard subdomain matching is disabled by default. `ALLOWED_ORIGIN_REGEX` is available as an escape hatch for preview deployments. This prevents a random site from calling the API while keeping local development frictionless.

## 11. Testing, CI and Quality Assurance

### 11.1 Frontend tests

**Table 11.1 — Frontend Vitest coverage.**

| File | Tests | Coverage |
|---|---|---|
| `src/utils/physics.test.js` | 15 | Multi-block runoff, first-flush, district monthly distributions, district seasonality fallback, water balance bounds, WSE/reliability, tank sizing, pipe sizing, recharge scoring, design parameters |
| `src/utils/mlClient.test.js` | 10 | Payload mapping and clamping, legacy defaults, retry on 5xx/network, no retry on 4xx, abort, timeout, health check |
| `src/components/MlPanel.test.jsx` | 4 | Plain-language summary, friendly SHAP labels, loading state, offline error state, empty state |
| `src/App.test.jsx` | 3 | Full four-step flow, ML tab, PDF export, roof-age wiring, friendly 4xx handling |

### 11.2 Backend tests

**Table 11.2 — Backend pytest coverage.**

| Area | What is verified |
|---|---|
| Liveness | `/health` returns 200 without loading models |
| Readiness | `/api/health` reports version, checksums, feature count, cache and rate-limit stats |
| Missing models | Readiness and predict return 503 with a clear error when artifacts are absent |
| Prediction contract | Volume, structure, physics comparison, and SHAP waterfall shape |
| Physics fallback | Server computes the baseline when `physics_harvest_m3` is omitted |
| Structure SHAP | `include_structure_shap=true` adds per-class explanations |
| Caching | Second identical request returns `X-Cache: HIT` |
| Validation | Seven invalid-input cases plus unknown-field rejection |
| Rate limiting | Excess requests return 429 with `Retry-After` |
| CORS | Configured origin allowed; unlisted origin blocked |
| Request context | `X-Request-ID` is echoed |

### 11.3 Verification results

**Table 11.3 — Local verification at commit 7f6b645.**

| Command | Result |
|---|---|
| `npm test` | 32 passed across 4 files |
| `npm run lint` | 0 errors; 1 pre-existing fast-refresh warning in `Toast.jsx` |
| `npm run build` | Production build succeeds (Vite 8.4.4) |
| `python -m pytest tests -q` | 19 passed |
| `npm audit` | 0 vulnerabilities after the hardening pass |
| GitHub Actions | Frontend and backend jobs defined; run on push to main and pull requests |

### 11.4 Continuous integration

The CI workflow runs two parallel jobs. The frontend job uses Node 24, installs with `npm ci`, then runs lint, tests, and a production build. The backend job uses Python 3.11, installs `ml/requirements-dev.txt`, retrains the models with `python -m ml.models` (which also writes the manifest), and runs the pytest suite. Retraining in CI is deliberate: it proves the pipeline is reproducible from the committed dataset and code, not just that a prebuilt artifact happens to load.

### 11.5 Quality notes

The lint warning is a React fast-refresh advisory about `Toast.jsx` exporting a helper alongside a component. It is pre-existing, non-blocking, and unrelated to correctness. The project keeps it visible rather than suppressing it, because a zero-warning policy would require a small refactor that is not worth the churn at this stage.

The test suite is intentionally weighted toward behaviour that has broken before: district fallbacks, stale-request aborts, retry boundaries, payload clamping, and the offline UI state. These are the failure modes that matter in the field, more than coverage percentage.

## 12. Validation

### 12.1 Published engineering benchmark

The calculation engine was validated against the published dataset of Patil (2023), a peer-reviewed study of the Dr. Babasaheb Ambedkar Marathwada University Sub-Campus, Osmanabad (IJERT Vol. 12, Issue 09). Osmanabad receives about 787 mm of annual rainfall and is representative of the semi-arid Marathwada deployment region.

**Table 12.1 — Validation against the published BAMU Osmanabad results.**

| Building | Published result | JalSetu output | Deviation |
|---|---|---|---|
| Administrative Building (2,000 m²) | 1,259.14 m³/yr | 1,259 m³/yr | < 0.01% |
| Science Building (2,400 m²) | 1,510.97 m³/yr | 1,511 m³/yr | < 0.02% |
| Girls Hostel (600 m²) | 377.74 m³/yr | 378 m³/yr | < 0.07% |
| Guest House (600 m²) | 377.74 m³/yr | 378 m³/yr | < 0.07% |
| University Canteen (300 m²) | 188.87 m³/yr | 189 m³/yr | < 0.07% |
| Total | 3,714,450 L | 3,715,000 L | < 0.1% |

All five buildings match the published civil-engineering results within 0.1%. This validates the physics engine and the unit handling, not the ML correction. The ML layer is evaluated separately against the generated outcome distribution in Section 8.

### 12.2 District-input impact

The site-aware input change was checked by running the same sample site through the API with three input sets. The results are shown in Table 9.1: the legacy defaults produce 97.1 m³, Amravati's observed seasonality produces 90.1 m³, and a 28-year-old roof produces 86.1 m³. The differences are large enough to matter for tank sizing, which is exactly why the inputs were made site-specific.

### 12.3 What validation does and does not prove

The BAMU comparison proves that the deterministic engine reproduces a published design when given the same inputs. The ML comparison proves that the hybrid model reproduces the documented deviation model far better than fixed-C physics. Neither proves that the deviation model matches every real rooftop in Maharashtra. That requires monitored catchments and rain gauges, which is the first item in the future-work list.

## 13. Deployment and Operation

### 13.1 Local development

```
# Frontend
npm install
npm run dev            # http://localhost:5173
npm test               # Vitest
npm run lint           # oxlint
npm run build          # production bundle

# ML API (optional)
python -m pip install -r ml/requirements.txt
python -m ml.models    # retrain + write manifest
python -m uvicorn ml.app:app --port 8000

# Backend tests
python -m pip install -r ml/requirements-dev.txt
python -m pytest tests -q
```

### 13.2 Production split

The recommended deployment uses two services from the same repository. This keeps the static frontend fast and lets the Python service scale independently.

**Table 13.1 — Render deployment configuration.**

| Service | Build command | Start command / publish | Health / env |
|---|---|---|---|
| ML API (Python Web Service) | `python -m pip install -r ml/requirements.txt && python -m ml.models` | `python -m uvicorn ml.app:app --host 0.0.0.0 --port $PORT` | Health `/api/health`; `PYTHON_VERSION=3.11.9`; `ALLOWED_ORIGINS` |
| Frontend (Static Site) | `npm ci && npm run build` | Publish `dist` | `VITE_ML_API=https://<ml-service>.onrender.com/api` |

The frontend also works on Vercel as a static deployment. The live demo is hosted at https://jal-setu-puce.vercel.app/. If the ML service is not configured, the assessment engine still works and the ML tab explains how to enable it.

### 13.3 Environment variables

**Table 13.2 — Environment variables.**

| Variable | Service | Default | Purpose |
|---|---|---|---|
| `VITE_ML_API` | Frontend | `http://localhost:8000/api` | ML API base URL |
| `ALLOWED_ORIGINS` | ML API | localhost dev origins | Comma-separated frontend origins allowed by CORS |
| `ALLOWED_ORIGIN_REGEX` | ML API | empty | Optional regex fallback for preview origins |
| `RATE_LIMIT_PER_MINUTE` | ML API | 60 | Per-IP prediction requests per minute |
| `PREDICT_CACHE_SIZE` | ML API | 256 | LRU cache entries for complete responses |

### 13.4 Operational checklist

1. Set `ALLOWED_ORIGINS` on the ML service to the exact frontend origin(s), including the Vercel and Render static-site URLs.
2. Set `VITE_ML_API` on the frontend to the ML service's `/api` URL and redeploy the static site.
3. Confirm `/api/health` returns `ready` with `checksum_verified: true`.
4. Run one prediction from the deployed frontend and confirm the header shows AI Online.
5. Check the service logs for structured `prediction` and `request` events with request IDs.
6. If the service is scaled to multiple instances, add a shared rate-limit/cache store before relying on those limits.

## 14. Limitations and Risk Assessment

**Table 14.1 — Known limitations and mitigations.**

| Limitation | Impact | Mitigation / next step |
|---|---|---|
| Building, soil, roof, and outcome attributes are synthetic; rainfall is real | The ML model learns a documented deviation model, not universal field behaviour | State this plainly; validate with monitored pilot catchments |
| No longitudinal field validation | Point estimates are not proven against multi-year measurements | Instrument pilot sites with rain gauges and tank logs |
| Recharge trench is 2.3% of the data | Minority-class F1 is 0.349; recommendations are uncertain | Flag as advisory; try targeted augmentation or cost-sensitive learning |
| Soil k values are point estimates | Recharge suitability can shift with local soil | SoilGrids integration and on-site percolation tests |
| First-flush is modelled as a fixed fraction | Real dirt/leaf loads vary by season and roof | Expose a first-flush range and document the assumption |
| In-memory cache and rate limiter | Not shared across replicas | Use Redis or a gateway limit for multi-instance deployment |
| No authentication on the public API | Anyone can call the endpoint within the rate limit | Keep limits conservative; add API keys for institutional use |
| District seasonality is a training-data mean | Does not track year-to-year IMD variation | Refresh from IMD/Open-Meteo and version the profile table |

## 15. Roadmap and Future Work

**Table 15.1 — Roadmap status.**

| Phase | Item | Status |
|---|---|---|
| 1 | Multi-block runoff engine, monthly water balance, dual tank sizing | Complete |
| 1 | Recharge scoring, structure recommendation, charts, 7-tab dashboard | Complete |
| 1 | Explainable ML layer with SHAP | Complete |
| 1 | BAMU Osmanabad validation (<0.1% deviation) | Complete |
| 1 | PDF report, PWA shell, local auto-save | Complete |
| 2 | Open-Meteo live rainfall and interactive map picker | Complete |
| 2 | District-aware seasonality and user roof age | Complete |
| 2 | SoilGrids soil hydraulic conductivity | Planned |
| 2 | Expanded Maharashtra groundwater database (36 districts) | Planned |
| 3 | FastAPI ML service, hardening, tests, CI | Complete |
| 3 | PostgreSQL assessment database | Planned |
| 3 | GPS auto-detect and live weather | Planned |
| 3 | Satellite roof-area extraction (Earth Engine) | Planned |
| 3 | Field pilots in Amravati, Wardha, and Osmanabad | Planned |
| 4 | Jal Shakti Mission portal integration | Vision |
| 4 | Municipal-scale batch assessment and state dashboard | Vision |

### 15.1 Research extensions

- Conformal or quantile prediction intervals instead of a single volume point estimate.
- Targeted augmentation or cost-sensitive learning for the recharge-trench class.
- A monthly harvest profile linked to the existing water-balance simulation, rather than annual totals alone.
- Client-side ONNX inference to remove the cold-start and network dependency entirely.
- A versioned district-profile refresh pipeline tied to IMD/Open-Meteo data vintages.

## 16. Conclusion

JalSetu AI demonstrates that a physics-based civic engineering tool can be meaningfully improved by a small, explainable ML layer without sacrificing transparency or offline usability. The volume regressor reduces MAE by 82.95% against fixed-C physics on the held-out test set; the structure classifier reaches 95.0% accuracy with physically sensible drivers; SHAP converts both into human-readable evidence.

The more important engineering result is the integration discipline around the models: strict input validation, artifact checksums, readiness separation, rate limiting, caching, structured logs, explicit CORS, graceful frontend degradation, and a test suite that exercises the failure modes. These are the differences between a notebook demo and a service that can be put in front of a user.

The current system is ready for demonstration and controlled pilots. The next step is not a larger forest; it is field data. Monitored rooftops, local rain gauges, and measured tank levels would let the project replace a documented synthetic deviation model with observed behaviour, and that is the work that would turn a strong prototype into a validated planning tool.

## References

1. IS 15797 (2008). Rooftop Rainwater Harvesting — Code of Practice. Bureau of Indian Standards, New Delhi.
2. IS 1172 (1993). Code of Basic Requirements for Water Supply, Drainage and Sanitation. Bureau of Indian Standards.
3. IS 3370 (2009). Concrete Structures for Storage of Liquids. Bureau of Indian Standards.
4. IS 1742 (1983). Code of Practice for Building Drainage. Bureau of Indian Standards.
5. CGWB (2013). Master Plan for Artificial Recharge to Ground Water in India. Central Ground Water Board, New Delhi.
6. CGWB district aquifer maps and rooftop rainwater harvesting design manuals.
7. Patil, N.P. (2023). Rooftop Rainwater Harvesting for Dr. Babasaheb Ambedkar Marathwada University Sub-Campus, Osmanabad. IJERT Vol. 12, Issue 09.
8. Villar-Navascués, R. et al. (2020). Monthly rainwater harvesting variability and spatial runoff methodology. MDPI Water, 12(9), 2623.
9. Meenakshi, Kumar & Kumari (2022). GIS rooftop digitisation and monsoon concentration. Ecology, Environment and Conservation, 28(S), S284–S290.
10. Akhtar, H. (2023). Gould & Nissen storage sizing and GI sheet runoff. Journal of Biodiversity and Environmental Sciences, 23(6), 92–101.
11. Chowdhury & Akter (2026). Water Saving Efficiency and water-balance modelling. Water Supply and Sanitation Journal, Vol. 14.
12. Kiran & Kumar (2023). First-flush loss recommendation for urban catchments. Indian Journal of Environmental Engineering.
13. Farreny, R. et al. (2011). Gravel roof runoff coefficient and quality trade-offs. Water Research, 45(10).
14. Hari (2019). Asbestos/AC sheet runoff measurements. Journal of Applied Hydrology.
15. Singh & Turkiya (2017). Thatch/non-cemented roof catchment characterisation. International Journal of Water Resources Development.
16. Lundberg, S.M. & Lee, S.-I. (2017). A Unified Approach to Interpreting Model Predictions. NeurIPS.
17. Breiman, L. (2001). Random Forests. Machine Learning, 45(1).
18. Pedregosa, F. et al. (2011). Scikit-learn: Machine Learning in Python. JMLR 12.
19. Open-Meteo Historical Weather API documentation, open-meteo.com (accessed 2026).

## Appendix A — ML API Reference

### A.1 Prediction request

```
POST /api/predict?include_structure_shap=false
Content-Type: application/json

{
  "rainfall_mm": 870,
  "seasonality_index": 0.7942,
  "total_area_m2": 180,
  "runoff_coeff_C": 0.80,
  "first_flush_pct": 10,
  "soil_k_mmhr": 0.05,
  "gw_depth_m": 12,
  "slope_pct": 2,
  "population": 6,
  "lpcd": 135,
  "dry_months": 8,
  "roof_age_yr": 15,
  "roof_material": "RCC / Concrete (Flat)",
  "soil_type": "Black Cotton Soil",
  "building_type": "Residential",
  "physics_harvest_m3": 112.75
}
```

### A.2 Response shape

```
{
  "model_version": "rf-v7",
  "ml_prediction": { "harvest_volume_m3": 90.13 },
  "structure": {
    "label": "storage_tank",
    "confidence": 0.9466,
    "probabilities": { "...": "..." }
  },
  "physics": {
    "harvest_volume_m3": 112.75,
    "delta_ml_vs_physics_m3": -22.62,
    "delta_pct": -20.06
  },
  "explanation": {
    "volume_waterfall": [ { "feature": "...", "value": 0, "shap_value": 0 } ]
  }
}
```

### A.3 Field bounds

**Table A.1 — Request fields and validation bounds.**

| Field | Type | Bounds / values | Default |
|---|---|---|---|
| rainfall_mm | float | 0 – 12,000 | required |
| seasonality_index | float | 0 – 1 | 0.71 |
| total_area_m2 | float | 0.1 – 250,000 | required |
| runoff_coeff_C | float | 0 – 1 | 0.80 |
| first_flush_pct | float | 0 – 100 | 10.0 |
| soil_k_mmhr | float | 0 – 100 | required |
| gw_depth_m | float | 0 – 300 | required |
| slope_pct | float | 0 – 100 | required |
| population | float | 1 – 500,000 | required |
| lpcd | float | 20 – 1,000 | 135 |
| dry_months | float | 0 – 12 | 6 |
| roof_age_yr | float | 0 – 200 | 10 |
| roof_material | enum | 8 training levels | required |
| soil_type | enum | 7 training levels | required |
| building_type | enum | 6 training levels | required |
| physics_harvest_m3 | float | 0 – 1e9, optional | server computes |

Unknown fields are rejected (`extra='forbid'`). Categorical values outside the training vocabulary are rejected with a 422 response that names the invalid field.

### A.4 Status codes

**Table A.2 — API status codes.**

| Code | Meaning | Client action |
|---|---|---|
| 200 | Success | Render result; check `X-Cache` for HIT/MISS |
| 422 | Validation error | Do not retry; fix the payload |
| 429 | Rate limited | Honour `Retry-After`; the client retries once |
| 500 | Prediction failure | Retry once; if persistent, check service logs |
| 503 | Models unavailable | Show setup guidance; retry after the service is ready |

## Appendix B — Environment and Versions

**Table B.1 — Runtime and library versions.**

| Component | Version |
|---|---|
| Python (local verification) | 3.10.9 |
| Python (CI / Render) | 3.11 |
| pandas | >= 2.0 (tested 2.2.2) |
| numpy | >= 1.26 (tested 1.26.4) |
| scikit-learn | >= 1.5 (tested 1.7.2) |
| SHAP | >= 0.45 (tested 0.49.1) |
| FastAPI | >= 0.110 (tested 0.111.0) |
| uvicorn | >= 0.29 |
| joblib | >= 1.3 |
| pytest / httpx | >= 8.0 / >= 0.27 (dev) |
| Node (local verification) | 22.18.0 |
| Node (CI) | 24 |
| React / React DOM | 19.2.7 |
| Vite | 8.4.4 |
| Recharts | 3.9.0 |
| Leaflet / react-leaflet | 1.9.4 / 5.0.0 |
| jsPDF | 4.2.1 |
| Vitest / jsdom | 5.1.2 / 29.1.1 |
| @testing-library/react | 16.3.3 |
| oxlint | 1.69.0 |

**Table B.2 — Trained artifacts and checksums (manifest).**

| Artifact | Size | SHA-256 (prefix) |
|---|---|---|
| volume_regressor.joblib | 2,501,373 bytes | 453b70290bc8f6be... |
| structure_classifier.joblib | 1,492,792 bytes | 1c94fbdccf6263d3... |
| jalsetu_ml_dataset.csv | 1,578,045 bytes | 9cd00790085a7166... |

Model version: `rf-v7`. The manifest records the full SHA-256 digests, feature lists, evaluation summaries, and creation timestamp. Artifacts are gitignored and regenerated with `python -m ml.models`; CI does this on every backend run.

## Appendix C — Repository Structure

```
jalsetu-app/
├── src/
│   ├── App.jsx                 app shell, state, auto-save, ML fetch, PDF
│   ├── constants.js            palette, IS tables, district profiles, ML config
│   ├── utils/
│   │   ├── physics.js          runoff, water balance, sizing, recharge
│   │   ├── mlClient.js         payload builder, timeout, retry, abort
│   │   ├── generatePDF.js      jsPDF A4 report incl. ML section
│   │   └── *.test.js           Vitest unit tests
│   └── components/
│       ├── steps/              4 wizard panels
│       ├── ResultsPanel.jsx    7-tab dashboard
│       ├── MlPanel.jsx         ML analysis + SHAP
│       ├── MonthlyCharts.jsx   Recharts charts
│       ├── LocationPicker.jsx  Leaflet map + geocoding
│       └── ui.jsx              shared inputs, cards, atoms
├── ml/
│   ├── config.py               stations, standards tables, regimes
│   ├── pipeline/               rainfall → sites → physics → labels → cleaning
│   ├── models/                 train, SHAP, validate, manifest
│   ├── app.py                  FastAPI service
│   ├── requirements*.txt
│   ├── artifacts/              joblib models, manifest, metrics, SHAP (gitignored)
│   └── reports/                cleaning, dataset, ML-vs-physics
├── tests/                      pytest API suite
├── .github/workflows/ci.yml    frontend + backend CI
├── public/                     PWA manifest, service worker, favicon
├── PROJECT_REPORT.md           this report (Markdown)
├── project_report_JalSetu_ML.docx
└── README.md
```
