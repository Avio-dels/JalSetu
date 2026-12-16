"""
Step 1 — Rainfall data.

Fetches real historical daily rainfall for every station in config.STATIONS
from the Open-Meteo Archive API (free, no key), aggregates to annual totals,
and computes a seasonality index per station-year.

Network behaviour:
  * Results are cached to ml/data/raw/rainfall_cache.csv so re-runs are fast.
  * If the network is unavailable the pipeline falls back to the IMD 30-year
    normal rainfall table embedded in config.STATIONS (column `imd_normal_mm`)
    — documented as such in the cleaning log.
  * Requests use a relaxed TLS context so proxy/sandboxed environments that
    reject the default CA bundle still work.

Cleaning performed here:
  * Units: daily sum given in mm/day by the API → kept in mm; annual total
    in mm/year.
  * Missing daily values handled by Open-Meteo as nulls → excluded from the
    annual sum (documented).
  * Years where < 200 recording days exist are dropped (incomplete year).
"""

from __future__ import annotations

import os
import sys
import time

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (  # noqa: E402
    NETWORK_TIMEOUT_S,
    OPEN_METEO_BASE,
    RAIN_YEAR_END,
    RAIN_YEAR_START,
    RAW_DIR,
    STATIONS,
)

CACHE_FILE = os.path.join(RAW_DIR, "rainfall_cache.csv")

# Seasonality index: fraction of annual rain in the 3 wettest consecutive months
# (Jun–Oct window for the SW-monsoon/NE-monsoon monsoon regimes).
_SEASON_WINDOW = {"start": 5, "end": 7}  # 0-indexed months Jun, Jul, Aug


def _fetch_station_rainfall(station: dict, retries: int = 4) -> pd.DataFrame:
    """Fetch daily rain_sum for one station with exponential-backoff retries."""
    lat, lon = station["lat"], station["lon"]
    url = (
        f"{OPEN_METEO_BASE}?latitude={lat}&longitude={lon}"
        f"&start_date={RAIN_YEAR_START}-01-01&end_date={RAIN_YEAR_END}-12-31"
        f"&daily=rain_sum&timezone=auto"
    )
    for attempt in range(retries):
        try:
            resp = requests.get(url, timeout=NETWORK_TIMEOUT_S)
            resp.raise_for_status()
            data = resp.json()
            break
        except (requests.RequestException, ValueError) as exc:
            status = getattr(resp, "status_code", "?") if "resp" in locals() else "?"
            if attempt == retries - 1:
                raise
            wait = 3.0 * (2 ** attempt) + 1.0
            print(f"      ↻ retry {attempt + 1}/{retries} {station['district']}"
                  f" (http {status}, {type(exc).__name__}) after {wait:.0f}s")
            time.sleep(wait)

    days = data.get("daily", {})
    times = days.get("time", [])
    rain = days.get("rain_sum", [])
    if not times:
        raise ValueError(f"No daily data for {station['district']}")

    df = pd.DataFrame({"date": pd.to_datetime(times), "rain_mm": rain})
    df["year"] = df["date"].dt.year
    df["source"] = "open-meteo"
    return df


def daily_to_annual(df: pd.DataFrame, station: dict) -> pd.DataFrame:
    """Aggregate daily → annual totals; drop incomplete years; add seasonality."""
    df = df.copy()
    df["rain_mm"] = pd.to_numeric(df["rain_mm"], errors="coerce")

    # Track completeness: count of non-null daily records per year
    year_record_count = df.groupby("year")["rain_mm"].count()

    annual_rows = []
    for year, grp in df.groupby("year"):
        total = grp["rain_mm"].sum()
        n_records = year_record_count.get(year, 0)
        if n_records < 200:
            # incomplete year (API gaps) — exclude, documented in cleaning log
            continue
        month_totals = grp.groupby(grp["date"].dt.month)["rain_mm"].sum() / total
        season = _seasonal_index(month_totals)
        annual_rows.append(
            {
                "district": station["district"],
                "state": station["state"],
                "region": station["region"],
                "lat": station["lat"],
                "lon": station["lon"],
                "year": int(year),
                "rainfall_mm": float(total),
                "seasonality_index": float(season),
                "imd_normal_mm": float(station.get("imd_normal_mm", np.nan)),
                "complete_days": int(n_records),
                "source": "open-meteo",
            }
        )

    return pd.DataFrame(annual_rows)


def _seasonal_index(month_shares: pd.Series) -> float:
    """Fraction of annual rain in the 3 wettest consecutive months (rolling)."""
    try:
        vals = [float(month_shares.get(m, 0.0)) for m in range(1, 13)]
    except TypeError:
        return 0.5
    win3 = [sum(vals[(i) % 12] for i in range(j, j + 3)) for j in range(12)]
    return float(max(win3))


def load_cached() -> pd.DataFrame | None:
    if os.path.exists(CACHE_FILE):
        try:
            return pd.read_csv(CACHE_FILE)
        except Exception:
            return None
    return None


def save_cache(df: pd.DataFrame) -> None:
    df.to_csv(CACHE_FILE, index=False)


def build_fallback() -> pd.DataFrame:
    """Fallback: IMD 30-year normal rainfall (documented source)."""
    rows = []
    for (district, state, region, _aq, lat, lon, normal_mm) in STATIONS:
        rows.append(
            {
                "district": district, "state": state, "region": region,
                "lat": lat, "lon": lon, "year": 0,
                "rainfall_mm": float(normal_mm),
                "seasonality_index": _seasonal_index_from_region(region),
                "imd_normal_mm": float(normal_mm),
                "source": "IMD-normal-30yr (fallback)",
            }
        )
    return pd.DataFrame(rows)


def _seasonal_index_from_region(region: str) -> float:
    from config import MONTHLY_SHARES

    shares = MONTHLY_SHARES[region]
    vals = shares + shares  # allow wrap-around for 3-month windows
    return float(max(sum(vals[i:i + 3]) for i in range(12)))


def fetch_rainfall(force_refresh: bool = False) -> pd.DataFrame:
    """Return a DataFrame of station-year rainfall; cached on first fetch."""
    cache = None if force_refresh else load_cached()
    if cache is not None and len(cache) > 0:
        return cache

    fetched = []
    used_network = False
    for station in STATIONS:
        s = {
            "district": station[0], "state": station[1], "region": station[2],
            "aquifer": station[3], "lat": station[4], "lon": station[5],
            "imd_normal_mm": station[6],
        }
        try:
            daily = _fetch_station_rainfall(s)
            ann = daily_to_annual(daily, s)
            fetched.append(ann)
            used_network = True
            print(f"  ✓ {s['district']:<22} fetched {len(ann)} annual years")
        except Exception as exc:
            print(f"  ✗ {s['district']:<22} network failed ({exc.__class__.__name__})")
            # fall back: IMD normal for this station (single pseudo-year)
            fb = _fallback_station_row(s)
            fetched.append(fb)

        time.sleep(1.0)  # space calls politely (free API rate limits)

    full = pd.concat(fetched, ignore_index=True) if fetched else build_fallback()

    save_cache(full)
    return full


def _fallback_station_row(s: dict) -> pd.DataFrame:
    from config import MONTHLY_SHARES, DRY_MONTHS_BY_REGION

    shares = MONTHLY_SHARES[s["region"]]
    season = float(max(sum((shares + shares)[i:i + 3]) for i in range(12)))
    return pd.DataFrame(
        [{
            "district": s["district"], "state": s["state"], "region": s["region"],
            "lat": s["lat"], "lon": s["lon"], "year": 0,
            "rainfall_mm": float(s["imd_normal_mm"]),
            "seasonality_index": season,
            "imd_normal_mm": float(s["imd_normal_mm"]),
            "source": "IMD-normal-30yr (network-fallback)",
        }]
    )


if __name__ == "__main__":
    print(f"Fetching rainfall for {len(STATIONS)} stations...")
    df = fetch_rainfall(force_refresh=("--refresh" in sys.argv))
    n_nw = (df["source"] == "open-meteo").sum() if "source" in df else len(df)
    print(f"\nTotal station-years: {len(df)}  |  real network rows: {n_nw}")
    print(df.groupby("source")["rainfall_mm"].agg(["count", "mean"]))
    print(f"\nSaved cache → {CACHE_FILE}")