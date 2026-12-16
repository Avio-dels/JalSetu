"""
Step 3 — Physics engine + deviation model.

Physics (rational method, IS:15797):
    V_physics = R [m] × A [m²] × C × (1 − FF/100)
    where R = annual rainfall (mm ÷ 1000), A = total roof area (m²),
    C = runoff coefficient of the roof material, FF = first-flush loss %.
This is the exact formula implemented in the JalSetu v6 front-end engine.

Observed harvest — why ML is justified:
The fixed-C formula above cannot adapt to:
  1. Soil infiltration loss  — runoff contacting soft ground en route to the
     tank; scales with soil infiltration rate k (NBSS&LUP class).
  2. Roof degradation        — ageing roofs lose C (surface weathering).
  3. Seasonal overflow       — monsoon-concentrated rainfall (high
     seasonality_index) causes tank/bypass overflow in peak months.
  4. Regional systematic offset — e.g. Deccan basalt catchments measure
     lower runoff than the generic C predicts (Patil 2023).

observed = V_physics × (1 + soil_loss + degradation + overflow + regional) × (1 + ε)
    ε ~ N(0, 0.03)   (measurement/noise)

These deviations are the *systematic signal* the ML regressor is trained to
recover, and the SHAP explanation is expected to rank C, area, rainfall first
(agreeing with physics) while soil, seasonality and roof age carry residual
explanatory power (the "ML advantage").
"""

from __future__ import annotations

import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from config import (  # noqa: E402
    MEASUREMENT_NOISE_STD,
    REGIONAL_OFFSET,
    ROOF_AGE_OFFSETS,
    SEASONALITY_THRESHOLD,
    SEASONAL_OVERFLOW_COEF,
    SOIL_DEVIATION_COEF,
)


def physics_harvest(rainfall_mm: float, area_m2: float, coeff_C: float, ff_pct: float) -> float:
    """V = R × A × C × (1 − FF) / 1000  [m³/yr]  — IS:15797 rational method."""
    r_m = rainfall_mm / 1000.0
    return float(r_m * area_m2 * coeff_C * (1.0 - ff_pct / 100.0))


def soil_loss_pct(soil_k: float) -> float:
    """Runoff lost to ground contact before tank; scales with infiltration rate."""
    return -0.02 - 0.10 * float(np.clip((soil_k - 0.5) / 9.5, 0.0, 1.0))


def roof_degradation_pct(roof_age_yr: float) -> float:
    """Runoff coefficient degradation with age (weathering)."""
    keys = sorted(ROOF_AGE_OFFSETS.keys())
    if roof_age_yr <= keys[1]:
        return float(ROOF_AGE_OFFSETS[keys[0]])
    for i in range(1, len(keys)):
        if roof_age_yr <= keys[i]:
            return float(ROOF_AGE_OFFSETS[keys[i - 1]])
    return float(ROOF_AGE_OFFSETS[keys[-1]])


def seasonal_overflow_pct(seasonality_index: float) -> float:
    """Extra overflow when rainfall is heavily monsoon-concentrated."""
    if seasonality_index <= SEASONALITY_THRESHOLD:
        return 0.0
    excess = (seasonality_index - SEASONALITY_THRESHOLD) / (1.0 - SEASONALITY_THRESHOLD)
    return float(-SEASONAL_OVERFLOW_COEF * excess)


def regional_offset_pct(region: str) -> float:
    """Systematic regional deviation relative to generic runoff coefficient."""
    return float(REGIONAL_OFFSET.get(region, 0.0))


def recharge_score(gw_depth: float, soil_k: float, slope_pct: float, rainfall_mm: float) -> float:
    """
    CGWB recharge suitability score (0–100), mirroring calcRechargeScore in the
    JalSetu v6 frontend. Combined weighting: groundwater depth (30), soil
    permeability (30), rainfall (25), slope (15).
    """
    s = 0.0
    if gw_depth > 20:   s += 30
    elif gw_depth > 10: s += 20
    elif gw_depth > 5:  s += 10
    else:               s += 5

    if soil_k > 5:     s += 30
    elif soil_k > 1:   s += 20
    elif soil_k > 0.1: s += 10
    else:              s += 3

    if rainfall_mm > 800:   s += 25
    elif rainfall_mm > 500: s += 15
    else:                    s += 5

    if slope_pct < 2:      s += 15
    elif slope_pct < 5:    s += 10
    elif slope_pct < 10:   s += 5

    return float(min(s, 100.0))


def add_physics_and_deviations(df: pd.DataFrame, rng: np.random.Generator | None = None) -> pd.DataFrame:
    """
    Attach physics_harvest_m3, observed_harvest_m3, deviation_pct and
    recharge_score columns to the site-profile dataframe.
    """
    rng = rng or np.random.default_rng(0)
    out = df.copy()

    out["physics_harvest_m3"] = out.apply(
        lambda r: physics_harvest(r["rainfall_mm"], r["total_area_m2"],
                                  r["runoff_coeff_C"], r["first_flush_pct"]),
        axis=1,
    )

    soil = out["soil_k_mmhr"].map(soil_loss_pct)
    degrade = out["roof_age_yr"].map(roof_degradation_pct)
    overflow = out["seasonality_index"].map(seasonal_overflow_pct)
    regional = out["region"].map(regional_offset_pct)
    noise = rng.normal(0.0, MEASUREMENT_NOISE_STD, len(out))

    out["deviation_pct"] = (soil + degrade + overflow + regional) * 100.0
    total_factor = 1.0 + (soil + degrade + overflow + regional)
    out["observed_harvest_m3"] = out["physics_harvest_m3"] * total_factor * (1.0 + noise)
    out["recharge_score"] = out.apply(
        lambda r: recharge_score(r["gw_depth_m"], r["soil_k_mmhr"], r["slope_pct"], r["rainfall_mm"]),
        axis=1,
    )

    for col in ("physics_harvest_m3", "observed_harvest_m3", "deviation_pct", "recharge_score"):
        out[col] = out[col].round(3)
    return out


if __name__ == "__main__":
    print("physics_harvest(870mm, 180m², 0.80, 10%) = ",
          physics_harvest(870, 180, 0.80, 10), "m³")
    print("soil_loss_pct(k=5) = ", soil_loss_pct(5))
    print("roof_degradation_pct(20yr) = ", roof_degradation_pct(20))
    print("seasonal_overflow_pct(0.72) = ", seasonal_overflow_pct(0.72))
    print("recharge_score(15m, 2mm/hr, 3%, 870mm) = ", recharge_score(15, 2, 3, 870))