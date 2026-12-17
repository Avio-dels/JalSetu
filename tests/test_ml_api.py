"""Backend contract, validation, caching, rate-limit and readiness tests."""

from __future__ import annotations

import pytest

from ml.app import parse_allowed_origins
from ml.models.common import VOLUME_FEATURE_COLS

STRUCTURE_LABELS = {"percolation_pit", "storage_tank", "recharge_trench"}


# ── health / readiness ────────────────────────────────────────────────────────
def test_liveness_probe_is_lightweight(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "jalsetu-ml"}
    assert res.headers.get("X-Request-ID")
    assert res.headers.get("X-Response-Time-Ms")


def test_readiness_reports_version_and_checksums(client):
    res = client.get("/api/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ready"
    assert body["service"] == "jalsetu-ml"
    assert body["model_version"]
    assert body["checksum_verified"] is True
    assert set(body["artifacts"]) == {
        "volume_regressor.joblib",
        "structure_classifier.joblib",
    }
    for digest in body["artifacts"].values():
        assert isinstance(digest, str) and len(digest) == 64
    assert body["n_features"] == len(VOLUME_FEATURE_COLS)
    assert body["prediction_cache"]["maxsize"] >= 1
    assert body["rate_limit_per_minute"] >= 1


def test_readiness_and_predict_return_503_when_models_missing(client, app_module, monkeypatch, tmp_path, valid_payload):
    monkeypatch.setattr(app_module, "VOLUME_PATH", str(tmp_path / "missing_volume.joblib"))
    monkeypatch.setattr(app_module, "STRUCTURE_PATH", str(tmp_path / "missing_structure.joblib"))
    monkeypatch.setattr(app_module, "_volume_model", None)
    monkeypatch.setattr(app_module, "_structure_model", None)

    health = client.get("/api/health")
    assert health.status_code == 503
    assert health.json()["status"] == "models-unavailable"

    # Liveness still succeeds so the platform does not kill a starting container.
    assert client.get("/health").status_code == 200

    predict = client.post("/api/predict", json=valid_payload)
    assert predict.status_code == 503


# ── prediction contract ───────────────────────────────────────────────────────
def test_predict_contract_and_shap_waterfall(client, valid_payload):
    res = client.post("/api/predict", json=valid_payload)
    assert res.status_code == 200
    assert res.headers["X-Cache"] == "MISS"
    body = res.json()

    assert body["model_version"]
    assert set(body["model_artifact_sha256"]) == {
        "volume_regressor.joblib",
        "structure_classifier.joblib",
    }
    assert body["input"]["rainfall_mm"] == pytest.approx(870.0)
    assert "physics_harvest_m3" not in body["input"]

    ml_volume = body["ml_prediction"]["harvest_volume_m3"]
    assert ml_volume > 0

    physics = body["physics"]
    assert physics["harvest_volume_m3"] == pytest.approx(112.75)
    assert physics["delta_ml_vs_physics_m3"] == pytest.approx(
        round(ml_volume - 112.75, 2), abs=0.02
    )
    expected_pct = round((ml_volume - 112.75) / 112.75 * 100, 2)
    assert physics["delta_pct"] == pytest.approx(expected_pct, abs=0.02)

    structure = body["structure"]
    assert structure["label"] in STRUCTURE_LABELS
    assert set(structure["probabilities"]) == STRUCTURE_LABELS
    assert sum(structure["probabilities"].values()) == pytest.approx(1.0, abs=0.01)
    assert structure["confidence"] == structure["probabilities"][structure["label"]]

    waterfall = body["explanation"]["volume_waterfall"]
    assert len(waterfall) > 0
    assert all({"feature", "value", "shap_value"} <= set(e) for e in waterfall)
    magnitudes = [abs(e["shap_value"]) for e in waterfall]
    assert magnitudes == sorted(magnitudes, reverse=True)


def test_predict_computes_physics_baseline_when_omitted(client, valid_payload):
    payload = {k: v for k, v in valid_payload.items() if k != "physics_harvest_m3"}
    payload.update({"rainfall_mm": 1000.0, "total_area_m2": 100.0, "runoff_coeff_C": 0.8, "first_flush_pct": 10.0})

    res = client.post("/api/predict", json=payload)
    assert res.status_code == 200
    # 1000 * 100 * 0.8 * (1 - 0.10) / 1000 = 72.0 m³
    assert res.json()["physics"]["harvest_volume_m3"] == pytest.approx(72.0)


def test_predict_structure_shap_toggle(client, valid_payload):
    res = client.post("/api/predict?include_structure_shap=true", json=valid_payload)
    assert res.status_code == 200
    structure_shap = res.json()["explanation"]["structure_shap"]
    assert {entry["class"] for entry in structure_shap} == STRUCTURE_LABELS
    for entry in structure_shap:
        assert entry["top"]
        magnitudes = [abs(e["shap_value"]) for e in entry["top"]]
        assert magnitudes == sorted(magnitudes, reverse=True)


# ── caching ───────────────────────────────────────────────────────────────────
def test_predict_responses_are_cached(client, valid_payload):
    first = client.post("/api/predict", json=valid_payload)
    second = client.post("/api/predict", json=valid_payload)
    assert first.status_code == second.status_code == 200
    assert first.headers["X-Cache"] == "MISS"
    assert second.headers["X-Cache"] == "HIT"
    assert first.json() == second.json()

    changed = dict(valid_payload, rainfall_mm=871.0)
    third = client.post("/api/predict", json=changed)
    assert third.headers["X-Cache"] == "MISS"

    health = client.get("/api/health").json()
    assert health["prediction_cache"]["hits"] == 1
    assert health["prediction_cache"]["misses"] == 2


# ── validation ────────────────────────────────────────────────────────────────
@pytest.mark.parametrize(
    "field,value",
    [
        ("roof_material", "Unobtainium Sheet"),
        ("soil_type", "Moon Dust"),
        ("building_type", "Castle"),
        ("total_area_m2", -5),
        ("first_flush_pct", 150),
        ("population", 0),
        ("rainfall_mm", None),
    ],
)
def test_predict_rejects_invalid_input(client, valid_payload, field, value):
    payload = dict(valid_payload)
    if value is None:
        payload.pop(field)
    else:
        payload[field] = value
    res = client.post("/api/predict", json=payload)
    assert res.status_code == 422


def test_predict_rejects_unknown_fields(client, valid_payload):
    payload = dict(valid_payload, unexpected_field="oops")
    res = client.post("/api/predict", json=payload)
    assert res.status_code == 422


# ── rate limiting, CORS, headers ──────────────────────────────────────────────
def test_rate_limit_returns_429_with_retry_after(client, app_module, valid_payload):
    app_module.rate_limiter.limit = 2
    headers = {"Origin": "http://localhost:5173"}
    try:
        first = client.post("/api/predict", json=valid_payload, headers=headers)
        second = client.post("/api/predict", json=valid_payload, headers=headers)
        third = client.post("/api/predict", json=valid_payload, headers=headers)

        assert first.status_code == 200
        assert second.status_code == 200
        assert third.status_code == 429
        assert int(third.headers["Retry-After"]) >= 1
        assert third.headers["X-RateLimit-Limit"] == "2"
        assert third.headers["X-RateLimit-Remaining"] == "0"
        # CORS must remain outermost so browsers can read the 429 response.
        assert third.headers.get("access-control-allow-origin") == "http://localhost:5173"

        # Health probes are exempt from the limit.
        assert client.get("/api/health").status_code == 200
    finally:
        app_module.rate_limiter.limit = app_module.RATE_LIMIT_PER_MINUTE
        app_module.rate_limiter.reset()


def test_cors_allows_configured_origin_and_blocks_others(client):
    allowed = client.options(
        "/api/predict",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = client.options(
        "/api/predict",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert blocked.headers.get("access-control-allow-origin") is None


def test_parse_allowed_origins():
    assert parse_allowed_origins(None) == []
    assert parse_allowed_origins(" , ") == []
    assert parse_allowed_origins(
        "https://jalsetu.vercel.app/, https://app.example.com, https://jalsetu.vercel.app"
    ) == ["https://jalsetu.vercel.app", "https://app.example.com"]


def test_request_id_is_echoed(client):
    res = client.get("/health", headers={"X-Request-ID": "trace-123"})
    assert res.headers["X-Request-ID"] == "trace-123"
