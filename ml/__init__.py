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

import sys

# Windows consoles/pipes default to cp1252 and crash on the pipeline's
# unicode progress output (→, ✓, ═). Force UTF-8 where supported.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass