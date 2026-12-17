"""
ml/app.py
─────────
FastAPI backend serving JalSetu ML predictions + explanations.

Endpoints:
  GET  /health                         – lightweight liveness probe (always 200)
  GET  /api/health                     – readiness probe (503 until models load)
  POST /api/predict                    – ML harvest prediction + structure
                                         recommendation + physics comparison +
                                         local SHAP waterfall (volume model).
                                         ?include_structure_shap=true adds
                                         per-class classifier SHAP.

Operational features:
  - Models are preloaded during application startup (FastAPI lifespan).
  - Model version + SHA-256 checksums from ml/artifacts/manifest.json are
    exposed in /api/health and verified against the loaded joblib files.
  - In-memory sliding-window rate limiting per client IP (RATE_LIMIT_PER_MINUTE).
  - LRU cache for full prediction responses (PREDICT_CACHE_SIZE).
  - Structured JSON request logs with request IDs and latency.
  - Strict enum validation for categorical inputs.
  - CORS allow-list from ALLOWED_ORIGINS (+ localhost dev origins).

Run:  python -m uvicorn ml.app:app --port 8000
"""

from __future__ import annotations

import json
import logging
import os
import time
import uuid
from collections import OrderedDict, defaultdict, deque
from contextlib import asynccontextmanager
from functools import lru_cache
from threading import Lock
from typing import Deque, List, Literal, Optional

import joblib
import numpy as np
import pandas as pd
import shap
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.base import BaseHTTPMiddleware

from .models.common import (
    ARTIFACTS,
    CATEGORIC_FEATURES,
    MODEL_VERSION,
    NUMERIC_FEATURES,
    VOLUME_FEATURE_COLS,
    VOLUME_NUMERIC_FEATURES,
    file_sha256,
    get_encoded_feature_names,
)

# ── paths ──────────────────────────────────────────────────────────────────────
VOLUME_PATH       = os.path.join(ARTIFACTS, "volume_regressor.joblib")
STRUCTURE_PATH    = os.path.join(ARTIFACTS, "structure_classifier.joblib")
MANIFEST_PATH     = os.path.join(ARTIFACTS, "manifest.json")
SHAP_SUMMARY_PATH = os.path.join(ARTIFACTS, "shap_summary.json")


# ── logging (structured JSON lines) ────────────────────────────────────────────
logger = logging.getLogger("jalsetu.ml")
if not logger.handlers:
    _handler = logging.StreamHandler()
    _handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(_handler)
    logger.setLevel(logging.INFO)
    logger.propagate = False


def _log_event(event: str, **fields) -> None:
    payload = {
        "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "event": event,
        **fields,
    }
    logger.info(json.dumps(payload, default=str))


# ── settings ───────────────────────────────────────────────────────────────────
def _env_int(name: str, default: int, minimum: int = 0) -> int:
    raw = os.environ.get(name)
    if raw is None:
        return default
    try:
        return max(int(raw), minimum)
    except (TypeError, ValueError):
        _log_event("invalid_env_value", name=name, value=raw, fallback=default)
        return default


RATE_LIMIT_PER_MINUTE = _env_int("RATE_LIMIT_PER_MINUTE", 60, minimum=1)
PREDICT_CACHE_SIZE    = _env_int("PREDICT_CACHE_SIZE", 256, minimum=1)
RATE_LIMIT_WINDOW_SECONDS = 60.0

_LOCAL_DEV_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]


def parse_allowed_origins(raw: str | None) -> List[str]:
    """Parse a comma-separated ALLOWED_ORIGINS value into a clean list."""
    if not raw:
        return []
    return list(dict.fromkeys(o.strip().rstrip("/") for o in raw.split(",") if o.strip()))


ALLOWED_ORIGINS = list(dict.fromkeys(
    _LOCAL_DEV_ORIGINS + parse_allowed_origins(os.environ.get("ALLOWED_ORIGINS"))
))
ALLOWED_ORIGIN_REGEX = os.environ.get("ALLOWED_ORIGIN_REGEX", "").strip() or None


# ── request model ─────────────────────────────────────────────────────────────
# Categorical levels are pinned to the exact one-hot levels seen during training.
RoofMaterial = Literal[
    "Asbestos / AC Sheet",
    "Asphalt Sheet",
    "Gravel Roof",
    "Mangalore / Clay Tile",
    "Metal Sheet / GI",
    "RCC / Concrete (Flat)",
    "RCC / Concrete (Inclined)",
    "Thatch / Non-cemented",
]
SoilType = Literal[
    "Black Cotton Soil",
    "Clay (Low)",
    "Clay-Loam (Medium)",
    "Laterite",
    "Loam (Medium-High)",
    "Sandy (Very High)",
    "Sandy-Loam (High)",
]
BuildingType = Literal[
    "Hospital",
    "Hostel",
    "Industry",
    "Office",
    "Residential",
    "School / College",
]


class PredictRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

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

    # categorical features — pinned to the exact one-hot levels used in training
    roof_material:      RoofMaterial = Field(..., description="Roof material enum")
    soil_type:          SoilType = Field(..., description="Soil type enum")
    building_type:      BuildingType = Field(..., description="Building type enum")

    # optional physics inputs (for the ML-vs-physics comparison side-by-side)
    physics_harvest_m3: Optional[float] = Field(
        None, ge=0, le=1e9, description="Physics prediction already computed client-side")


# ── rate limiter ───────────────────────────────────────────────────────────────
class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window limiter keyed by client IP."""

    def __init__(self, limit: int, window_seconds: float = RATE_LIMIT_WINDOW_SECONDS):
        self.limit = limit
        self.window_seconds = window_seconds
        self._hits: dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> tuple[bool, int, int]:
        """Return (allowed, remaining, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= self.limit:
                retry_after = max(1, int(self.window_seconds - (now - q[0])) + 1)
                return False, 0, retry_after
            q.append(now)
            remaining = max(self.limit - len(q), 0)
            if len(self._hits) > 10_000:
                stale = [k for k, dq in self._hits.items() if not dq or dq[-1] <= cutoff]
                for k in stale:
                    self._hits.pop(k, None)
            return True, remaining, 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


# ── prediction cache ───────────────────────────────────────────────────────────
class PredictionCache:
    """Small thread-safe LRU cache for complete prediction responses."""

    def __init__(self, maxsize: int = PREDICT_CACHE_SIZE):
        self.maxsize = max(1, int(maxsize))
        self._items: "OrderedDict[tuple, dict]" = OrderedDict()
        self._lock = Lock()
        self.hits = 0
        self.misses = 0

    def get(self, key: tuple) -> Optional[dict]:
        with self._lock:
            if key in self._items:
                self._items.move_to_end(key)
                self.hits += 1
                return self._items[key]
            self.misses += 1
            return None

    def set(self, key: tuple, value: dict) -> None:
        with self._lock:
            self._items[key] = value
            self._items.move_to_end(key)
            while len(self._items) > self.maxsize:
                self._items.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._items.clear()
            self.hits = 0
            self.misses = 0

    def stats(self) -> dict:
        with self._lock:
            return {
                "size": len(self._items),
                "maxsize": self.maxsize,
                "hits": self.hits,
                "misses": self.misses,
            }


rate_limiter = SlidingWindowRateLimiter(limit=RATE_LIMIT_PER_MINUTE)
prediction_cache = PredictionCache(maxsize=PREDICT_CACHE_SIZE)


# ── middleware ─────────────────────────────────────────────────────────────────
def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, limiter: SlidingWindowRateLimiter, exempt_paths=("/health", "/api/health")):
        super().__init__(app)
        self.limiter = limiter
        self.exempt_paths = exempt_paths

    async def dispatch(self, request: Request, call_next):
        if request.method == "OPTIONS" or request.url.path in self.exempt_paths:
            return await call_next(request)

        client = _client_ip(request)
        allowed, remaining, retry_after = self.limiter.check(client)
        if not allowed:
            _log_event("rate_limited", client=client, path=request.url.path)
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please try again shortly."},
                headers={
                    "Retry-After": str(retry_after),
                    "X-RateLimit-Limit": str(self.limiter.limit),
                    "X-RateLimit-Remaining": "0",
                },
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(self.limiter.limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Adds request IDs / timing headers and writes one structured log line."""

    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
        request.state.request_id = request_id
        start = time.perf_counter()
        status_code = 500
        try:
            response = await call_next(request)
            status_code = response.status_code
        except Exception:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            _log_event(
                "request_error",
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                status=status_code,
                duration_ms=duration_ms,
                client=_client_ip(request),
            )
            raise

        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time-Ms"] = str(duration_ms)
        _log_event(
            "request",
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            status=status_code,
            duration_ms=duration_ms,
            client=_client_ip(request),
        )
        return response


# ── lazy-loaded models ────────────────────────────────────────────────────────
_volume_model = None      # Pipeline(preprocessor -> RandomForestRegressor)
_structure_model = None   # Pipeline(preprocessor -> RandomForestClassifier)
_shap_explainer_volume  = None
_shap_explainer_structure = None
_VOLUME_FEAT_NAMES = None
_STRUCTURE_FEAT_NAMES = None
_MODEL_META: Optional[dict] = None
_load_lock = Lock()


def _read_manifest() -> Optional[dict]:
    if not os.path.exists(MANIFEST_PATH):
        return None
    try:
        with open(MANIFEST_PATH, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError) as exc:
        _log_event("manifest_read_failed", error=str(exc))
        return None


def _load_models():
    global _volume_model, _structure_model, _shap_explainer_volume, _shap_explainer_structure
    global _VOLUME_FEAT_NAMES, _STRUCTURE_FEAT_NAMES, _MODEL_META

    if _volume_model is not None:
        return
    with _load_lock:
        if _volume_model is not None:      # another thread finished loading
            return
        missing = [p for p in (VOLUME_PATH, STRUCTURE_PATH) if not os.path.exists(p)]
        if missing:
            raise RuntimeError(
                "Model artefacts not found. Run `python -m ml.models` first. "
                f"Missing: {', '.join(os.path.basename(p) for p in missing)}"
            )

        started = time.perf_counter()
        try:
            volume_model = joblib.load(VOLUME_PATH)
            structure_model = joblib.load(STRUCTURE_PATH)
        except Exception as exc:
            raise RuntimeError(f"Failed to load model artefacts: {exc}") from exc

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

        # Version + checksum metadata (manifest is optional for older artifacts)
        manifest = _read_manifest()
        artifact_hashes = {
            os.path.basename(VOLUME_PATH): file_sha256(VOLUME_PATH),
            os.path.basename(STRUCTURE_PATH): file_sha256(STRUCTURE_PATH),
        }
        manifest_hashes = {
            name: (info or {}).get("sha256")
            for name, info in ((manifest or {}).get("artifacts") or {}).items()
        }
        checksum_verified = None
        if manifest_hashes:
            checksum_verified = all(
                manifest_hashes.get(name) == digest
                for name, digest in artifact_hashes.items()
            )
            if not checksum_verified:
                _log_event(
                    "artifact_checksum_mismatch",
                    expected=manifest_hashes,
                    actual=artifact_hashes,
                )

        _MODEL_META = {
            "model_version": (manifest or {}).get("model_version") or MODEL_VERSION,
            "manifest_version": (manifest or {}).get("model_version"),
            "artifact_sha256": artifact_hashes,
            "checksum_verified": checksum_verified,
        }

        _volume_model = volume_model
        _structure_model = structure_model
        _volume_shap_values_cached.cache_clear()
        prediction_cache.clear()

        load_ms = round((time.perf_counter() - started) * 1000, 1)
        _log_event(
            "models_loaded",
            model_version=_MODEL_META["model_version"],
            artifact_sha256=artifact_hashes,
            checksum_verified=checksum_verified,
            load_ms=load_ms,
        )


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


# ── prediction helpers ─────────────────────────────────────────────────────────
def compute_physics_volume(req: PredictRequest) -> float:
    """IS:15797 fixed-C baseline (or the client-provided value)."""
    if req.physics_harvest_m3 is not None:
        return float(req.physics_harvest_m3)
    return (
        req.rainfall_mm * req.total_area_m2 * req.runoff_coeff_C
        * (1 - req.first_flush_pct / 100.0) / 1000.0
    )


def _cache_key(req: PredictRequest, include_structure_shap: bool) -> tuple:
    numeric = tuple(round(float(getattr(req, f)), 6) for f in NUMERIC_FEATURES)
    categorical = tuple(str(getattr(req, f)) for f in CATEGORIC_FEATURES)
    physics = (
        None if req.physics_harvest_m3 is None
        else round(float(req.physics_harvest_m3), 6)
    )
    return numeric + categorical + (physics, bool(include_structure_shap))


def _compute_prediction(req: PredictRequest, include_structure_shap: bool) -> dict:
    physics_volume = compute_physics_volume(req)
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

    meta = _MODEL_META or {}
    return {
        "model_version": meta.get("model_version", MODEL_VERSION),
        "model_artifact_sha256": meta.get("artifact_sha256", {}),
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


# ── app ───────────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(_app: FastAPI):
    _log_event(
        "app_started",
        allowed_origins=ALLOWED_ORIGINS,
        rate_limit_per_minute=RATE_LIMIT_PER_MINUTE,
        predict_cache_size=PREDICT_CACHE_SIZE,
    )
    # Preload models at startup so the first user request is fast and readiness
    # reflects whether inference is actually available. A missing artifact must
    # not crash the process — /api/health reports 503 until it is fixed.
    try:
        _load_models()
    except RuntimeError as exc:
        _log_event("startup_model_load_failed", error=str(exc))
    yield


app = FastAPI(
    title="JalSetu ML API",
    description="Random Forest + SHAP for rooftop rainwater harvesting potential "
                "and site suitability (Objective 5: web integration).",
    version="0.8.0",
    lifespan=lifespan,
)

# Middleware order: CORS is outermost so 429/error responses still carry CORS
# headers; request logging wraps rate limiting so throttled calls are logged.
app.add_middleware(RateLimitMiddleware, limiter=rate_limiter)
app.add_middleware(RequestContextMiddleware)
_cors_options = dict(
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Request-ID"],
    expose_headers=[
        "X-Request-ID", "X-Response-Time-Ms", "X-Cache",
        "X-RateLimit-Limit", "X-RateLimit-Remaining",
    ],
)
if ALLOWED_ORIGIN_REGEX:
    _cors_options["allow_origin_regex"] = ALLOWED_ORIGIN_REGEX
app.add_middleware(CORSMiddleware, **_cors_options)

app.state.rate_limiter = rate_limiter
app.state.prediction_cache = prediction_cache


# ── endpoints ─────────────────────────────────────────────────────────────────
@app.get("/health")
def liveness():
    """Lightweight liveness probe — does not touch model artifacts."""
    return {"status": "ok", "service": "jalsetu-ml"}


@app.get("/api/health")
def readiness():
    """Readiness probe — returns 503 when model artifacts cannot be loaded."""
    try:
        _load_models()
    except RuntimeError as exc:
        return JSONResponse(
            status_code=503,
            content={
                "status": "models-unavailable",
                "service": "jalsetu-ml",
                "model_version": MODEL_VERSION,
                "error": str(exc),
            },
        )

    meta = _MODEL_META or {}
    return {
        "status": "ready",
        "service": "jalsetu-ml",
        "model_version": meta.get("model_version", MODEL_VERSION),
        "checksum_verified": meta.get("checksum_verified"),
        "artifacts": meta.get("artifact_sha256", {}),
        "model_artifacts": {
            "volume_regressor": os.path.basename(VOLUME_PATH),
            "structure_classifier": os.path.basename(STRUCTURE_PATH),
        },
        "n_features": len(VOLUME_FEATURE_COLS),
        "prediction_cache": prediction_cache.stats(),
        "rate_limit_per_minute": rate_limiter.limit,
    }


@app.post("/api/predict")
def predict(req: PredictRequest, request: Request, include_structure_shap: bool = False):
    """
    Predict harvest volume + recommended structure.

    `include_structure_shap` defaults to False because the web UI only renders
    the volume SHAP waterfall; set it true to also get per-class classifier SHAP.
    """
    request_id = getattr(request.state, "request_id", None)
    try:
        _load_models()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    key = _cache_key(req, include_structure_shap)
    cached = prediction_cache.get(key)
    if cached is not None:
        _log_event(
            "prediction",
            request_id=request_id,
            cache="hit",
            model_version=cached.get("model_version"),
        )
        return JSONResponse(content=cached, headers={"X-Cache": "HIT"})

    try:
        result = _compute_prediction(req, include_structure_shap)
    except Exception as exc:
        logger.exception(
            json.dumps({
                "ts": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "event": "prediction_failed",
                "request_id": request_id,
                "error": str(exc),
            })
        )
        raise HTTPException(status_code=500, detail="Prediction failed") from exc

    prediction_cache.set(key, result)
    _log_event(
        "prediction",
        request_id=request_id,
        cache="miss",
        model_version=result.get("model_version"),
        ml_volume=result["ml_prediction"]["harvest_volume_m3"],
        structure=result["structure"]["label"],
        confidence=result["structure"]["confidence"],
        include_structure_shap=include_structure_shap,
    )
    return JSONResponse(content=result, headers={"X-Cache": "MISS"})


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("ml.app:app", host="0.0.0.0", port=8000, reload=True)
