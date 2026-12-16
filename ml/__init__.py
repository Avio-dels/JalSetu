"""JalSetu ML — Explainable ML framework for rooftop rainwater harvesting.

Objectives
----------
1. Data collection & cleaning  (ml/pipeline/build_dataset.py)
2. Model 1 — harvest volume prediction (RandomForestRegressor + SHAP)
3. Model 2 — structure recommendation (RandomForestClassifier + SHAP)
4. SHAP explainability (global + local)
5. Web app integration (FastAPI backend + React frontend)

Project root is `ml/`. Run the data pipeline with:

    python -m ml.pipeline.build_dataset
"""