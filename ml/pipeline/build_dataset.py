"""
JalSetu ML — end-to-end data pipeline.

Run:  python -m ml.pipeline.build_dataset

Steps
-----
  1. rainfall.py        → fetch real station rainfall (Open-Meteo / IMD fallback)
  2. site_generator.py  → build building × station-year site profiles
  3. physics.py         → physics harvest + deviation model → observed harvest
  4. labels.py          → CGWB 3-class structure labels
  5. cleaning.py        → imputation, outlier treatment, dedup, unit checks
  6. Save               → CSV + parquet + data dictionary + cleaning log + summary

Outputs
-------
  ml/data/processed/jalsetu_ml_dataset.csv
  ml/data/processed/jalsetu_ml_dataset.parquet
  ml/data/processed/data_dictionary.csv
  ml/reports/cleaning_log.md
  ml/reports/dataset_summary.md
"""

from __future__ import annotations

import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Windows consoles default to cp1252 — force UTF-8 so reports print cleanly.
if sys.stdout and hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

from config import (  # noqa: E402
    PROCESSED_DIR,
    REPORTS_DIR,
    STATIONS,
    STRUCTURE_LABELS,
)
from pipeline.cleaning import CATEGORICAL_COLS, CONTINUOUS_COLS, CleaningLog, clean  # noqa: E402
from pipeline.labels import add_structure_labels  # noqa: E402
from pipeline.physics import add_physics_and_deviations  # noqa: E402
from pipeline.rainfall import fetch_rainfall  # noqa: E402
from pipeline.site_generator import generate_site_profiles  # noqa: E402

DATASET_CSV = os.path.join(PROCESSED_DIR, "jalsetu_ml_dataset.csv")
DATASET_PARQUET = os.path.join(PROCESSED_DIR, "jalsetu_ml_dataset.parquet")
DICT_CSV = os.path.join(PROCESSED_DIR, "data_dictionary.csv")
CLEAN_LOG_MD = os.path.join(REPORTS_DIR, "cleaning_log.md")
SUMMARY_MD = os.path.join(REPORTS_DIR, "dataset_summary.md")

# ─── DATA DICTIONARY ──────────────────────────────────────────────────────────
DATA_DICTIONARY = [
    # (column, type, source, description)
    ("site_id", "categorical", "generated",
     "Unique row key: {district}_{year}_{building_index} (location + time period)"),
    ("district", "categorical", "config.STATIONS", "District headquarters name"),
    ("state", "categorical", "config.STATIONS", "State"),
    ("region", "categorical", "config.STATIONS",
     "Climate/terrain region → drives soil, slope, seasonal and regional-offset sampling"),
    ("year", "integer", "rainfall API", "Calendar year of the rainfall record (2005–2021)"),
    ("lat", "continuous", "config.STATIONS", "Station latitude (degrees N)"),
    ("lon", "continuous", "config.STATIONS", "Station longitude (degrees E)"),
    ("rainfall_mm", "continuous", "Open-Meteo / IMD 30yr normal",
     "Annual rainfall total (mm/yr). REAL data where network available."),
    ("seasonality_index", "continuous", "derived from monthly rainfall",
     "Fraction of annual rain in the 3 wettest consecutive months (0.3–0.9). "
     "Higher = more monsoon-concentrated → higher overflow losses."),
    ("imd_normal_mm", "continuous", "IMD 30-yr normal table",
     "IMD normal annual rainfall for station (fallback reference only)"),
    ("rain_source", "categorical", "pipeline",
     "Data provenance: 'open-meteo' (fetched) or 'IMD-normal-30yr' (fallback)"),
    ("total_area_m2", "continuous", "synthetic (config ranges)",
     "Total roof catchment area (m²), log-normal 20–800 m²"),
    ("roof_material", "categorical", "synthetic (region-weighted)",
     "Roof material key matching IS:15797 runoff-coefficient categories"),
    ("runoff_coeff_C", "continuous", "IS:15797 / literature",
     "Runoff coefficient C of the roof material (0.50–0.90). Core physics input."),
    ("first_flush_pct", "continuous", "synthetic (IS:15797 5.2)",
     "First-flush diversion loss (% of annual runoff), β-distributed 5–15%"),
    ("soil_type", "categorical", "synthetic (NBSS&LUP / CGWB classes)",
     "Soil type key (7 classes) used to assign infiltration rate"),
    ("soil_k_mmhr", "continuous", "NBSS&LUP / CGWB",
     "Soil vertical infiltration rate k (mm/hr), 0.01–15 log-uniform noise"),
    ("gw_depth_m", "continuous", "CGWB aquifer maps",
     "Depth to groundwater below ground level (m), region-profiled log-normal 2–50 m"),
    ("slope_pct", "continuous", "synthetic (terrain beta)",
     "Ground slope (%), β-distributed from region terrain, 0–25%"),
    ("population", "integer", "synthetic (log-normal)",
     "Building occupants (2–500)"),
    ("building_type", "categorical", "synthetic (IS:1172 types)",
     "6 building categories; sets typical LPCD water demand"),
    ("lpcd", "continuous", "IS:1172",
     "Per-capita daily water demand (litres/person/day)"),
    ("dry_months", "integer", "synthetic (region)",
     "Count of dry months in the year (4–10 by region)"),
    ("roof_age_yr", "continuous", "synthetic",
     "Roof age in years (0–35) → degradation factor in deviation model"),
    # ── Targets ──
    ("physics_harvest_m3", "continuous TARGET", "physics engine",
     "V = R×A×C×(1−FF)/1000 (m³/yr) — the fixed-C physics prediction"),
    ("observed_harvest_m3", "continuous TARGET", "physics + deviation model",
     "Simulated observed harvest = physics × (1+soil+degradation+overflow+regional)×(1+ε). "
     "ML regressor target. The systematic residual ML should learn."),
    ("deviation_pct", "continuous", "derived",
     "Percent deviation applied (soil + degradation + overflow + regional); "
     "= (observed/physics − 1) before noise"),
    ("recharge_score", "continuous", "CGWB scoring (mirrors v6 engine)",
     "Recharge suitability score 0–100: GW depth(30) + soil k(30) + rainfall(25) + slope(15)"),
    ("structure_label", "categorical TARGET",
     "CGWB rule-derived + 5% boundary flip",
     "Recommended structure — 'storage_tank' | 'percolation_pit' | 'recharge_trench'. "
     "Classifier target."),
]


def build_dataset(force_refresh: bool = False) -> pd.DataFrame:
    print("═" * 62)
    print(" JalSetu ML — Data Pipeline Steps 1–5")
    print("═" * 62)

    # ── Step 1: rainfall ─────────────────────────────────────────────────────
    print("\n[1/5] Rainfall (real station data) ...")
    rain = fetch_rainfall(force_refresh=force_refresh)
    print(f"      → {len(rain)} station-year rows")
    if "source" in rain:
        print(rain.groupby("source")["rainfall_mm"].agg(["count", "mean"]).to_string())

    # ── Step 2: site profiles ────────────────────────────────────────────────
    print("\n[2/5] Site profile generation ...")
    sites = generate_site_profiles(rain)
    print(f"      → {len(sites)} building×station-year rows")

    # ── Step 3: physics + deviations ─────────────────────────────────────────
    print("\n[3/5] Physics engine + deviation model ...")
    rng = np.random.default_rng(11)
    sites = add_physics_and_deviations(sites, rng=rng)
    print(f"      mean deviation_pct = {sites['deviation_pct'].mean():.2f}%"
          f"  (range {sites['deviation_pct'].min():.1f} … {sites['deviation_pct'].max():.1f})")

    # ── Step 4: structure labels ─────────────────────────────────────────────
    print("\n[4/5] CGWB structure labels ...")
    sites = add_structure_labels(sites, rng=np.random.default_rng(7))
    print(sites["structure_label"].value_counts(normalize=True).round(3).to_string())

    # ── Step 4.5: simulate collection-gap missingness (features only) ───────
    # Only NON-core feature cells are made missing — rainfall, area and C are
    # required even for a partial observation, so they are always present.
    # Missingness is applied AFTER targets are computed.
    noncore = ["soil_type", "soil_k_mmhr", "gw_depth_m", "slope_pct",
               "population", "roof_material", "first_flush_pct", "roof_age_yr",
               "building_type", "dry_months"]
    gap_rng = np.random.default_rng(23)
    for col in noncore:
        if col in sites.columns:
            mask = gap_rng.random(len(sites)) < 0.015
            sites.loc[mask, col] = np.nan

    # ── Step 5: cleaning ─────────────────────────────────────────────────────
    print("\n[5/5] Cleaning ...")
    clog = CleaningLog()
    sites, clog = clean(sites, clog)

    # ── Final ordering of columns (dedupe first — structure_label appears
    #    both as a feature-listed cat col and as a target) ─────────────────
    key_cols = ["site_id", "district", "state", "region", "year", "lat", "lon"]
    feat_cols = [c for c in CONTINUOUS_COLS + CATEGORICAL_COLS
                 if c in sites.columns and c not in key_cols + ["site_id"]]
    target_cols = ["physics_harvest_m3", "observed_harvest_m3",
                   "deviation_pct", "recharge_score", "structure_label"]
    ordered = []
    for group in (key_cols, feat_cols, target_cols):
        for c in group:
            if c in sites.columns and c not in ordered:
                ordered.append(c)
    sites = sites[ordered].copy()

    return sites, clog


def write_outputs(sites: pd.DataFrame, clog: CleaningLog) -> None:
    sites.to_csv(DATASET_CSV, index=False)
    try:
        sites.to_parquet(DATASET_PARQUET, index=False)
    except ImportError:
        print("  (pyarrow not installed — skipping parquet)")

    # ── Data dictionary ──────────────────────────────────────────────────────
    dd = pd.DataFrame(DATA_DICTIONARY,
                      columns=["column", "type", "source", "description"])
    # merge computed ranges
    ranges = []
    for row in dd.itertuples():
        col = row.column
        if col in sites.columns:
            if pd.api.types.is_numeric_dtype(sites[col]):
                ranges.append(f"{sites[col].min():g} – {sites[col].max():g}")
            else:
                ranges.append(f"{sites[col].nunique()} levels")
        else:
            ranges.append("")
    dd["range_or_levels"] = ranges
    dd.to_csv(DICT_CSV, index=False)

    # ── Cleaning log (markdown deliverable) ──────────────────────────────────
    write_cleaning_log(clog, sites)

    # ── Dataset summary ──────────────────────────────────────────────────────
    write_summary(sites, clog)

    print(f"\n✓ Dataset        → {DATASET_CSV}")
    print(f"✓ Parquet        → {DATASET_PARQUET}")
    print(f"✓ Data dict      → {DICT_CSV}")
    print(f"✓ Cleaning log   → {CLEAN_LOG_MD}")
    print(f"✓ Summary        → {SUMMARY_MD}")


def write_cleaning_log(clog: CleaningLog, sites: pd.DataFrame) -> None:
    lines = [
        "# JalSetu ML — Cleaning Log",
        "",
        f"Dataset: `jalsetu_ml_dataset.csv`  ·  rows: **{len(sites):,}**",
        f"Generated automatically by `ml/pipeline/build_dataset.py`.",
        "",
        "## Cleaning operations",
        "",
        "| Step | Action | Before | After | Detail |",
        "|------|--------|--------|-------|--------|",
    ]
    for e in clog.entries:
        lines.append(f"| {e['step']} | {e['action']} | {e['n_before']} | {e['n_after']} | {e['detail']} |")
    lines += [
        "",
        "## Note",
        "",
        "Missing values in the feature columns were deliberately introduced "
        "after target computation (a random ~1–3% of non-core feature cells) to "
        "simulate real data-collection gaps and exercise the imputation path. "
        "Every unit in the dataset is SI (rainfall mm, area m², slope %, depth "
        "m, volume m³); deviation_pct and recharge_score are dimensionless.",
    ]
    with open(CLEAN_LOG_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def write_summary(sites: pd.DataFrame, clog: CleaningLog) -> None:
    desc = sites[CONTINUOUS_COLS + ["year"]].describe().T[["mean", "std", "min", "50%", "max"]]
    cat_counts = {c: sites[c].nunique() for c in CATEGORICAL_COLS if c in sites}
    label_dist = sites["structure_label"].value_counts(normalize=True).round(3).to_dict()

    lines = [
        "# JalSetu ML — Dataset Summary",
        "",
        f"- **Rows:** {len(sites):,}  (building×station-year)",
        f"- **Stations:** {sites['district'].nunique()}  |  "
        f"Years: {int(sites['year'].min())}–{int(sites['year'].max())}",
        f"- **Real rainfall rows:** {(sites['rain_source'] == 'open-meteo').sum():,}",
        "",
        "## Feature distributions (after cleaning)",
        "",
        "```",
        desc.round(2).to_string(),
        "```",
        "",
        "## Categorical levels",
        "",
        "```",
        str(cat_counts),
        "```",
        "",
        "## Structure label balance",
        "",
        "```",
        str(label_dist),
        "```",
        "",
        "## Cleaning summary",
        "",
        "\n".join(f"- **{e['action']}**: {e['detail']}" for e in clog.entries),
    ]
    with open(SUMMARY_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def main():
    force_refresh = "--refresh" in sys.argv
    sites, clog = build_dataset(force_refresh=force_refresh)
    write_outputs(sites, clog)
    print("\nDone. Ready for Objective 2 (volume regressor).")


if __name__ == "__main__":
    main()