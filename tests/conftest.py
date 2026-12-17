"""Shared pytest fixtures for the JalSetu ML backend tests."""

from __future__ import annotations

import os
import sys

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)


@pytest.fixture(scope="session")
def app_module():
    from ml import app as module

    if not (os.path.exists(module.VOLUME_PATH) and os.path.exists(module.STRUCTURE_PATH)):
        pytest.skip("Model artifacts missing; run `python -m ml.models` first")
    return module


@pytest.fixture()
def client(app_module):
    from fastapi.testclient import TestClient

    app_module.rate_limiter.limit = app_module.RATE_LIMIT_PER_MINUTE
    app_module.rate_limiter.reset()
    app_module.prediction_cache.clear()
    with TestClient(app_module.app) as test_client:
        yield test_client
    app_module.rate_limiter.reset()
    app_module.prediction_cache.clear()


@pytest.fixture()
def valid_payload():
    return {
        "rainfall_mm": 870.0,
        "seasonality_index": 0.71,
        "total_area_m2": 180.0,
        "runoff_coeff_C": 0.80,
        "first_flush_pct": 10.0,
        "soil_k_mmhr": 0.05,
        "gw_depth_m": 12.0,
        "slope_pct": 2.0,
        "population": 6,
        "lpcd": 135.0,
        "dry_months": 8.0,
        "roof_age_yr": 15.0,
        "roof_material": "RCC / Concrete (Flat)",
        "soil_type": "Black Cotton Soil",
        "building_type": "Residential",
        "physics_harvest_m3": 112.75,
    }
