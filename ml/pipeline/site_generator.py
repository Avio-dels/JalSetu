"""
Step 2 — Site record generation.

Combines the (real) rainfall rows from Step 1 with per-building site
parameters. Building parameters are drawn deterministically from the ranges
and distributions documented in ml/config.py so the whole dataset is
reproducible from RANDOM_SEED.

What is synthetic here (and why):
  * There is no public dataset of Indian rooftop catchment parameters, so roof
    area, roof material, slope, soil, groundwater depth, population and
    building type are generated within physically realistic, region-weighted
    ranges sourced from the IS:15797 / CGWB / NBSS&LUP literature compiled in
    config.py.
  * What is REAL: station coordinates and the year-by-year rainfall (fetched
    from Open-Meteo, or IMD 30-yr normals as fallback).

Each station gets `n_buildings` building profiles (fixed geometry) and one row
per (building × rainfall-year), so rainfall varies over time while the site
stays constant — the intended dataset key (location, time period).
"""

from __future__ import annotations

import os
import sys
import zlib

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (  # noqa: E402
    AREA_LOGNORM_MU,
    AREA_LOGNORM_SIGMA,
    AREA_MAX,
    AREA_MIN,
    BUILDING_TYPES,
    DRY_MONTHS_BY_REGION,
    FIRST_FLUSH_RANGE,
    GW_DEPTH_PROFILE,
    POP_LOGNORM_MU,
    POP_LOGNORM_SIGMA,
    POP_MAX,
    POP_MIN,
    RANDOM_SEED,
    REGION_TERRAIN,
    ROOF_AGE_RANGE,
    ROOF_MATERIALS,
    ROOF_MATERIAL_WEIGHTS,
    SLOPE_BETA,
    SOIL_REGION_WEIGHTS,
    SOIL_TYPES,
)

N_BUILDINGS_PER_STATION = 8          # → ~49 × 8 ≈ 390 building profiles


def _weighted_choice(rng: np.random.Generator, weights: dict) -> str:
    keys = list(weights.keys())
    vals = np.array([weights[k] for k in keys], dtype=float)
    vals /= vals.sum()
    return str(keys[rng.choice(len(keys), p=vals)])


def _soil_k(soil_type: str, rng: np.random.Generator) -> float:
    """Soil infiltration rate k: base value + log-uniform noise."""
    base = SOIL_TYPES[soil_type]["k"]
    noise = float(np.exp(rng.uniform(-0.5, 0.5)))
    return float(np.clip(base * noise, 0.01, 15.0))


def generate_site_profiles(rainfall: pd.DataFrame) -> pd.DataFrame:
    """
    Build building profiles once per station, then explode across rainfall years.

    rainfall: station-year rows from rainfall.fetch_rainfall().
    """
    rng = np.random.default_rng(RANDOM_SEED)

    rows = []
    for _, station in rainfall.groupby("district", as_index=False).first().iterrows():
        district = station["district"]
        region = station["region"]
        aquifer = station.get("aquifer", "mixed")

        soil_weights = SOIL_REGION_WEIGHTS[region]
        roof_weights = ROOF_MATERIAL_WEIGHTS[region]
        slope_a, slope_b = SLOPE_BETA[REGION_TERRAIN[region]]
        gwu, gws = GW_DEPTH_PROFILE.get(aquifer, GW_DEPTH_PROFILE["mixed"])
        dry_min, dry_max = DRY_MONTHS_BY_REGION[region]

        # deterministic per-station RNG so ordering is stable
        seed_key = zlib.crc32(district.encode("utf-8"))
        s_rng = np.random.default_rng(RANDOM_SEED + seed_key % 10_000)

        # per-build profile probability table (log-normal sampling)
        for _b in range(N_BUILDINGS_PER_STATION):
            area = float(np.clip(s_rng.lognormal(AREA_LOGNORM_MU, AREA_LOGNORM_SIGMA), AREA_MIN, AREA_MAX))
            pop = int(np.clip(s_rng.lognormal(POP_LOGNORM_MU, POP_LOGNORM_SIGMA), POP_MIN, POP_MAX))
            slope = float(np.clip(s_rng.beta(slope_a, slope_b) * 25, 0, 25))
            soil_type = _weighted_choice(s_rng, soil_weights)
            roof_type = _weighted_choice(s_rng, roof_weights)
            building_type = _weighted_choice(
                s_rng,
                {
                    "Residential": 0.58, "School / College": 0.10, "Hostel": 0.08,
                    "Office": 0.10, "Hospital": 0.06, "Industry": 0.08,
                },
            )
            first_flush = float(np.clip(s_rng.beta(5, 2) * 10 + 5, *FIRST_FLUSH_RANGE))
            dry_months = int(s_rng.integers(dry_min, dry_max + 1))
            gw_depth = float(np.clip(s_rng.lognormal(gwu, gws), 2, 50))
            roof_age = float(np.clip(s_rng.uniform(*ROOF_AGE_RANGE), 0, ROOF_AGE_RANGE[1]))

            profile = {
                "district": district, "state": station["state"], "region": region,
                "lat": station["lat"], "lon": station["lon"],
                "total_area_m2": area, "roof_material": roof_type,
                "runoff_coeff_C": ROOF_MATERIALS[roof_type]["C"],
                "first_flush_pct": first_flush,
                "soil_type": soil_type, "soil_k_mmhr": _soil_k(soil_type, s_rng),
                "gw_depth_m": gw_depth, "slope_pct": slope,
                "population": pop, "building_type": building_type,
                "lpcd": BUILDING_TYPES[building_type]["lpcd"],
                "dry_months": dry_months, "roof_age_yr": roof_age,
            }

            # expand across rainfall years
            for _, yr in rainfall[rainfall["district"] == district].iterrows():
                site_id = f"{district.replace(' ', '_')}_{int(yr['year'])}_B{_b + 1}"
                row = dict(profile)
                row.update({
                    "site_id": site_id,
                    "year": int(yr["year"]),
                    "rainfall_mm": float(yr["rainfall_mm"]),
                    "seasonality_index": float(yr["seasonality_index"]),
                    "imd_normal_mm": float(yr.get("imd_normal_mm", np.nan)),
                    "rain_source": str(yr.get("source", "open-meteo")),
                })
                rows.append(row)

    df = pd.DataFrame(rows)

    # Restore a stable index
    df = df.reset_index(drop=True)
    # Round spatial keys for cleaner output
    for col, dec in (("lat", 4), ("lon", 4), ("total_area_m2", 1), ("rainfall_mm", 1),
                     ("seasonality_index", 3), ("soil_k_mmhr", 2), ("gw_depth_m", 1),
                     ("slope_pct", 1), ("first_flush_pct", 1)):
        df[col] = df[col].round(dec)
    df["population"] = df["population"].astype(int)
    df["year"] = df["year"].astype(int)
    return df


if __name__ == "__main__":
    from rainfall import fetch_rainfall

    print("Fetching rainfall (Step 1) ...")
    rain = fetch_rainfall()
    print("Generating site profiles (Step 2) ...")
    sites = generate_site_profiles(rain)
    print(f"Profiles: {len(sites)} rows  |  buildings x station-years")
    print(sites[["district", "year", "rainfall_mm", "total_area_m2", "soil_type"]].head(8))
    print(f"\nNaN check:\n{sites.isna().sum()[sites.isna().sum() > 0]}")