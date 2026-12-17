"""
ml/app.py
─────────
FastAPI backend serving JalSetu ML predictions + explanations.

Endpoints:
  GET  /health  &  /api/health         – health check + model metadata
  POST /api/predict                    – ML harvest prediction + structure
                                         recommendation + physics comparison +
                                         local SHAP waterfall (volume model).
                                         ?include_structure_shap=true adds
                                         per-class classifier SHAP.

Run:  uvicorn ml.app:app --reload --port 8000
"""

from __future__ import annotations

import json
import os
from functools import lru_cache
from threading import Lock
from typing import List, Optional

import joblib
import numpy as np
import pandas as pd
import shap
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .models.common import (
    NUMERIC_FEATURES,
    CATEGORIC_FEATURES,
    VOLUME_NUMERIC_FEATURES,
    VOLUME_FEATURE_COLS,
    get_encoded_feature_names,
    ARTIFACTS,
)

# ── paths ──────────────────────────────────────────────────────────────────────
VOLUME_PATH       = os.path.join(ARTIFACTS, "volume_regressor.joblib")
STRUCTURE_PATH    = os.path.join(ARTIFACTS, "structure_classifier.joblib")
SHAP_SUMMARY_PATH = os.path.join(ARTIFACTS, "shap_summary.json")

MODEL_VERSION = "rf-v7"


# ── request model ─────────────────────────────────────────────────────────────
class PredictRequest(BaseModel):
    # numeric features
    rainfall_mm:        float = Field(..., ge=0, le=12000,
                                      description="Annual rainfall (mm/yr)")
    seasonality_index:  float = Field(0.71, ge=0, le=1,
                                      description="Fraction of rain in 3 wettest months (0–1)")
    total_area_m2:      float = Field(..., ge=0.1, le=250000,
                                      description="Total roof catchment area (m²)")
    runoff_coeff_C:     float = Field(0.80, ge=0, le=1,
                                      description="Area-weighted runoff coefficient (IS:15797)")
    first_flush_pct:    float = Field(10.0, ge=0, le=100,
                                      description="First-flush diversion (% of runoff)")
    soil_k_mmhr:        float = Field(..., ge=0, le=100,
                                      description="Soil vertical infiltration rate (mm/hr)")
    gw_depth_m:         float = Field(..., ge=0, le=300,
                                      description="Depth to groundwater (m)")
    slope_pct:          float = Field(..., ge=0, le=100,
                                      description="Ground slope (%)")
    population:         float = Field(..., ge=1, le=500000,
                                      description="Building occupants")
    lpcd:               float = Field(135, ge=20, le=1000,
                                      description="Per-capita daily water demand (L/p/d)")
    dry_months:         float = Field(6, ge=0, le=12,
                                      description="Dry months per year")
    roof_age_yr:        float = Field(10, ge=0, le=200,
                                      description="Roof age (years)")

    # categorical features — must match one-hot levels used in training
    roof_material:      str  = Field(..., description="Roof material enum")
    soil_type:          str  = Field(..., description="Soil type enum")
    building_type:      str  = Field(..., description="Building type enum")

    # optional physics inputs (for the ML-vs-physics comparison side-by-side)
    physics_harvest_m3: Optional[float] = Field(
        None, ge=0, description="Physics prediction already computed client-side")


# ── app ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="JalSetu ML API",
    description="Random Forest + SHAP for rooftop rainwater harvesting potential "
                "and site suitability (Objective 5: web integration).",
    version="0.7.0",
)

# CORS — allow the Vite dev server, common hosted frontends, and extra origins
# configured via the comma-separated ALLOWED_ORIGINS environment variable.
_extra_origins = [
    origin.strip()
    for origin in os.environ.get("ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        *_extra_origins,
    ],
    allow_origin_regex=r"https://[a-zA-Z0-9-]+\.(vercel\.app|onrender\.com|netlify\.app)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── lazy-loaded models ────────────────────────────────────────────────────────
_volume_model = None      # Pipeline(preprocessor -> RandomForestRegressor)
_structure_model = None   # Pipeline(preprocessor -> RandomForestClassifier)
_shap_explainer_volume  = None
_shap_explainer_structure = None
_VOLUME_FEAT_NAMES = None
_STRUCTURE_FEAT_NAMES = None
_load_lock = Lock()


def _load_models():
    global _volume_model, _structure_model, _shap_explainer_volume, _shap_explainer_structure
    global _VOLUME_FEAT_NAMES, _STRUCTURE_FEAT_NAMES

    if _volume_model is not None:
        return
    with _load_lock:
        if _volume_model is not None:      # another thread finished loading
            return
        if not os.path.exists(VOLUME_PATH) or not os.path.exists(STRUCTURE_PATH):
            raise RuntimeError(
                "Model artefacts not found. Run `python -m ml.models` first."
            )
        volume_model = joblib.load(VOLUME_PATH)
        structure_model = joblib.load(STRUCTURE_PATH)

        _VOLUME_FEAT_NAMES = get_encoded_feature_names(
            volume_model.named_steps["preprocessor"],
            VOLUME_NUMERIC_FEATURES,
        )
        _STRUCTURE_FEAT_NAMES = get_encoded_feature_names(
            structure_model.named_steps["preprocessor"]
        )

        # SHAP TreeExplainers (exact game-theoretic attributions)
        _shap_explainer_volume = shap.TreeExplainer(
            volume_model.named_steps["regressor"]
        )
        _shap_explainer_structure = shap.TreeExplainer(
            structure_model.named_steps["classifier"]
        )

        _volume_model = volume_model
        _structure_model = structure_model
        _volume_shap_values_cached.cache_clear()

        print("[ml.app] models loaded:\n"
              f"  volume     -> {os.path.basename(VOLUME_PATH)}\n"
              f"  structure  -> {os.path.basename(STRUCTURE_PATH)}")


def _frame_from_request(req: PredictRequest, physics_volume: float) -> pd.DataFrame:
    """Build a single-row DataFrame in the exact column order used in training."""
    row = {
        **{c: getattr(req, c) for c in NUMERIC_FEATURES},
        **{c: getattr(req, c) for c in CATEGORIC_FEATURES},
        # Volume model feature: always supplied (computed server-side if absent)
        "physics_harvest_m3": physics_volume,
    }
    df = pd.DataFrame([row])
    df = df[VOLUME_FEATURE_COLS]
    return df


@lru_cache(maxsize=256)
def _volume_shap_values_cached(flat_key: tuple) -> tuple:
    """
    Local TreeSHAP values for one encoded feature vector, cached by value.
    Repeat requests with identical inputs skip the TreeExplainer call.
    """
    X_enc = np.asarray(flat_key, dtype=float).reshape(1, -1)
    shap_values = _shap_explainer_volume.shap_values(X_enc)
    if isinstance(shap_values, np.ndarray) and shap_values.ndim >= 3:
        shap_values = shap_values.mean(axis=0)
    return tuple(float(v) for v in np.asarray(shap_values).reshape(-1))


def _shap_waterfall_volume(X_enc: np.ndarray, df_row: pd.DataFrame) -> List[dict]:
    """
    Compute local SHAP values for the volume regressor for a single row.
    Returns a list of {feature, value, shap_value} dicts sorted by
    |shap| descending — enough for a client-side waterfall chart.
    """
    key = tuple(float(v) for v in X_enc.reshape(-1))
    values = _volume_shap_values_cached(key)

    entries = []
    for name, sv in zip(_VOLUME_FEAT_NAMES, values):
        # Value of that feature for this row (raw, pre-one-hot)
        raw = None
        if name in df_row.columns:
            raw = float(df_row[name].iloc[0])
        entries.append({
            "feature": name,
            "value": raw,
            "shap_value": round(float(sv), 4),
        })
    entries.sort(key=lambda e: abs(e["shap_value"]), reverse=True)
    return entries[:20]


def _structure_explanation(X_enc: np.ndarray) -> List[dict]:
    """
    Local SHAP for the structure classifier: return per-class SHAP vectors
    for each class so the UI can show why that structure won.
    Labels are aligned to the model's `classes_` order (mismatched before).
    """
    model_classes = list(_structure_model.named_steps["classifier"].classes_)
    raw = _shap_explainer_structure.shap_values(X_enc)

    if isinstance(raw, np.ndarray) and raw.ndim == 3:
        # (n_samples, n_features, n_classes)
        per_class = [raw[0, :, i] for i in range(raw.shape[2])]
    elif isinstance(raw, list):
        per_class = [np.asarray(a).reshape(-1) for a in raw]
    else:
        per_class = [np.asarray(raw).reshape(-1)]

    out = []
    for ci, vec in enumerate(per_class):
        cls = model_classes[ci] if ci < len(model_classes) else f"class_{ci}"
        entries = [
            {"feature": name, "shap_value": round(float(v), 6)}
            for name, v in zip(_STRUCTURE_FEAT_NAMES, vec)
        ]
        entries.sort(key=lambda e: abs(e["shap_value"]), reverse=True)
        out.append({"class": cls, "top": entries[:12]})
    return out


# ── endpoints ─────────────────────────────────────────────────────────────────
@app.get("/health")
@app.get("/api/health")
def health():
    try:
        _load_models()
        status = "ready"
    except RuntimeError as exc:
        status = "models-missing"
        print(exc)
    return {
        "status": status,
        "service": "jalsetu-ml",
        "model_artifacts": {
            "volume_regressor": os.path.basename(VOLUME_PATH),
            "structure_classifier": os.path.basename(STRUCTURE_PATH),
        },
        "n_features": len(VOLUME_FEATURE_COLS),
    }


@app.post("/api/predict")
def predict(req: PredictRequest, include_structure_shap: bool = False):
    """
    Predict harvest volume + recommended structure.

    `include_structure_shap` defaults to False because the web UI only renders
    the volume SHAP waterfall; set it true to also get per-class classifier SHAP.
    """
    _load_models()

    # ── physics baseline (optional client-provided, else server computes) ──
    if req.physics_harvest_m3 is not None:
        physics_volume = float(req.physics_harvest_m3)
    else:
        physics_volume = (
            req.rainfall_mm * req.total_area_m2 * req.runoff_coeff_C
            * (1 - req.first_flush_pct / 100.0) / 1000.0
        )

    df_row = _frame_from_request(req, physics_volume)

    # Transform once per model (avoids repeated ColumnTransformer work)
    vol_pre = _volume_model.named_steps["preprocessor"]
    vol_reg = _volume_model.named_steps["regressor"]
    X_vol = vol_pre.transform(df_row)

    struct_pre = _structure_model.named_steps["preprocessor"]
    struct_clf = _structure_model.named_steps["classifier"]
    X_struct = struct_pre.transform(df_row)

    # ── volume regressor ─────────────────────────────────────────────────────
    ml_volume = float(vol_reg.predict(X_vol)[0])

    # ── structure classifier ──────────────────────────────────────────────────
    cls_proba = struct_clf.predict_proba(X_struct)[0]  # aligned to classes_
    classes = list(struct_clf.classes_)
    proba_map = {str(c): round(float(p), 4) for c, p in zip(classes, cls_proba)}
    ml_label = str(classes[int(np.argmax(cls_proba))])
    confidence = proba_map.get(ml_label, 0.0)

    # ── SHAP ──────────────────────────────────────────────────────────────────
    explanation = {"volume_waterfall": _shap_waterfall_volume(X_vol, df_row)}
    if include_structure_shap:
        explanation["structure_shap"] = _structure_explanation(X_struct)

    return {
        "model_version": MODEL_VERSION,
        "input": {**req.model_dump(exclude={"physics_harvest_m3"})},
        "ml_prediction": {
            "harvest_volume_m3": round(ml_volume, 2),
        },
        "structure": {
            "label": ml_label,
            "confidence": confidence,
            "probabilities": proba_map,
        },
        "physics": {
            "harvest_volume_m3": round(physics_volume, 2),
            "delta_ml_vs_physics_m3": round(ml_volume - physics_volume, 2),
            "delta_pct": round((ml_volume - physics_volume) / max(physics_volume, 1e-6) * 100, 2),
        },
        "explanation": explanation,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("ml.app:app", host="0.0.0.0", port=8000, reload=True)