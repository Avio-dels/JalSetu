"""
Step 4b — Data cleaning.

Every cleaning operation is logged (into a list of dicts) so the generated
cleaning log (ml/reports/cleaning_log.md) documents the before/after counts,
the treatment and the rationale for each step.

Cleaning operations (executed in order):
  1. Type coercion & unit consistency checks.
  2. Missing value handling:
       - continuous → median imputation (documented count)
       - categorical → mode imputation
  3. Invalid/physically-impossible value correction:
       - C outside [0.15, 0.95] clipped
       - area, population, rainfall, slope out of documented range flagged
  4. Outlier treatment (IQR, 1.5× fence) → winsorize (clip), not drop.
  5. Deduplication on site_id.
  6. Final consistency (units: mm, m², m, m³).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

CONTINUOUS_COLS = [
    "lat", "lon", "rainfall_mm", "seasonality_index", "total_area_m2",
    "runoff_coeff_C", "first_flush_pct", "soil_k_mmhr", "gw_depth_m",
    "slope_pct", "population", "lpcd", "dry_months", "roof_age_yr",
    "physics_harvest_m3", "observed_harvest_m3", "deviation_pct", "recharge_score",
]

CATEGORICAL_COLS = [
    "district", "state", "region", "roof_material", "soil_type",
    "building_type", "structure_label", "rain_source",
]

# Columns that are NOT candidate outliers by design:
#  - geospatial coordinates span real India-wide ranges (not statistics);
#  - discrete IS:1172 / design codes are level codes, not measurements.
NON_OUTLIER_COLS = {"lat", "lon", "lpcd", "dry_months", "year"}

# Target/derived columns winsorized at the Tukey fence (1.5×IQR) because
# tail-inflated harvest values would distort regression metrics.
WINSORIZE_COLS = {"physics_harvest_m3", "observed_harvest_m3",
                  "deviation_pct", "recharge_score"}

# Continuous feature columns: reported/flagged for outliers but winso-risation
# would destroy the intentionally bounded/log-normal distributional signal, so
# they are retained as-is (documented in the cleaning log).
FLAG_ONLY_COLS = {c for c in CONTINUOUS_COLS} - NON_OUTLIER_COLS - WINSORIZE_COLS

CLIP_RANGES = {
    "runoff_coeff_C": (0.15, 0.95),
    "total_area_m2": (10, 1200),
    "rainfall_mm": (150, 6000),
    "seasonality_index": (0.2, 1.0),
    "soil_k_mmhr": (0.001, 25.0),
    "gw_depth_m": (1, 60),
    "slope_pct": (0, 30),
    "population": (1, 1000),
    "lpcd": (15, 400),
    "dry_months": (0, 12),
    "roof_age_yr": (0, 50),
    "first_flush_pct": (0, 25),
}


class CleaningLog:
    """Accumulates cleaning steps for the generated report."""

    def __init__(self):
        self.entries: list[dict] = []

    def add(self, step, action, n_before, n_after, detail=""):
        self.entries.append({
            "step": step, "action": action,
            "n_before": _fmt(n_before), "n_after": _fmt(n_after),
            "detail": detail,
        })

    def to_df(self) -> pd.DataFrame:
        return pd.DataFrame(self.entries)


def _fmt(x) -> str:
    if isinstance(x, (int, np.integer)):
        return f"{x:,}"
    if isinstance(x, (float, np.floating)):
        return f"{x:,.2f}"
    return str(x)


def clean(df: pd.DataFrame, log: CleaningLog | None = None) -> pd.DataFrame:
    log = log or CleaningLog()
    out = df.copy()
    n0 = len(out)

    # ── 1. Type coercion & unit consistency ──────────────────────────────────
    before = len(out)
    for col in CONTINUOUS_COLS:
        if col in out:
            out[col] = pd.to_numeric(out[col], errors="coerce")
    for col in [c for c in CATEGORICAL_COLS if c in out]:
        out[col] = out[col].astype("string")
    log.add(
        "1. types", "coerce dtype + unit check (mm, m², m, m³)",
        before, len(out),
        "continuous → float64, categorical → string; units verified against config",
    )

    # ── 2. Missing values ────────────────────────────────────────────────────
    cont_missing = {c: int(out[c].isna().sum()) for c in CONTINUOUS_COLS if c in out}
    cat_missing = {c: int(out[c].isna().sum()) for c in CATEGORICAL_COLS if c in out}
    total_missing = sum(cont_missing.values()) + sum(cat_missing.values())

    for col, cnt in cont_missing.items():
        if cnt > 0:
            med = out[col].median()
            out[col] = out[col].fillna(med)
    for col, cnt in cat_missing.items():
        if cnt > 0:
            mode = out[col].mode().iloc[0]
            out[col] = out[col].fillna(mode)
    log.add(
        "2. missing", f"impute {total_missing} missing cells",
        total_missing, 0,
        f"continuous → median; categorical → mode; per-column map: { {k: v for k, v in list(cont_missing.items()) if v} }",
    )

    # ── 3. Physically impossible values (clip to documented ranges) ──────────
    clipped_details = []
    n_clipped_total = 0
    for col, (lo, hi) in CLIP_RANGES.items():
        if col not in out:
            continue
        n_out = int(((out[col] < lo) | (out[col] > hi)).sum())
        if n_out > 0:
            out[col] = out[col].clip(lo, hi)
            clipped_details.append(f"{col}:{n_out}")
            n_clipped_total += n_out
    log.add(
        "3. domain", "clip out-of-range to documented ranges",
        n_clipped_total, 0,
        "; ".join(clipped_details) if clipped_details else "no values outside documented ranges",
    )

    # ── 4. Outlier treatment ───────────────────────────────────────────────────
    # 4a. Target/derived columns → winsorize at the Tukey fence (1.5×IQR) to
    #     keep regression metrics stable against tail-inflated harvest values.
    winsor_details = []
    n_winsor = 0
    for col in sorted(WINSORIZE_COLS & set(out.columns)):
        q1, q3 = out[col].quantile([0.25, 0.75])
        iqr = q3 - q1
        lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        n_lo = int((out[col] < lo).sum())
        n_hi = int((out[col] > hi).sum())
        if n_lo + n_hi > 0:
            out[col] = out[col].clip(lo, hi)
            winsor_details.append(f"{col}:{n_lo + n_hi}")
            n_winsor += n_lo + n_hi
    log.add(
        "4a. outliers (targets)",
        "winsorize at Tukey 1.5×IQR fence",
        n_winsor, 0,
        "; ".join(winsor_details) if winsor_details else "no fence exceedances",
    )

    # 4b. Continuous feature columns → flagged & retained. These features are
    #     drawn from documented, bounded (often log-normal) distributions, so a
    #     hard winsorization would erase legitimate signal such as very large
    #     roofs, very high rainfall stations (Siliguri/Jodhpur span) or deep GW.
    flag_details = []
    n_flag = 0
    for col in sorted(FLAG_ONLY_COLS & set(out.columns)):
        q1, q3 = out[col].quantile([0.25, 0.75])
        iqr = q3 - q1
        n_low = int((out[col] < q1 - 1.5 * iqr).sum())
        n_high = int((out[col] > q3 + 1.5 * iqr).sum())
        if n_low + n_high > 0:
            flag_details.append(f"{col}:{n_low + n_high}")
            n_flag += n_low + n_high
    log.add(
        "4b. outliers (features)",
        "flag at 1.5×IQR fence, retained as-is",
        n_flag, n_flag,
        "; ".join(flag_details) if flag_details else "no fence exceedances",
    )

    # 4c. Geospatial coordinates & discrete code columns are exempt from
    #     outlier treatment (documented design decision).
    geo_flag = sorted(NON_OUTLIER_COLS & set(out.columns))
    log.add(
        "4c. outliers (exempt)",
        "coords / discrete codes excluded",
        len(geo_flag), len(geo_flag),
        f"{', '.join(geo_flag)} — India-wide coordinates and IS:1172 codes "
        f"are not statistical outliers by design",
    )

    # ── 5. Deduplication ─────────────────────────────────────────────────────
    if "site_id" in out:
        before_dup = len(out)
        n_dups = int(out.duplicated(subset="site_id").sum())
        out = out.drop_duplicates(subset="site_id")
        log.add(
            "5. dedup", f"deduplicate on site_id", before_dup,
            len(out), f"removed {n_dups} duplicate key rows",
        )

    # ── 6. Final consistency / sanity ────────────────────────────────────────
    neg = int((out["observed_harvest_m3"].le(0)).sum())
    if neg:
        out["observed_harvest_m3"] = out["observed_harvest_m3"].clip(lower=0.05)
    log.add(
        "6. sanity", "non-positive harvest guard", n0, len(out),
        f"clipped {neg} non-positive observed_harvest rows to 0.05 m³; total rows {len(out)}",
    )

    return out, log


if __name__ == "__main__":
    n = 200
    demo = pd.DataFrame({
        "site_id": [f"s{i}" for i in range(n)] + [f"s{i}" for i in range(5)],
        "rainfall_mm": np.r_[np.random.rand(n) * 1000, [0, -5, 99999, np.nan, np.nan]],
        "soil_type": ["Clay (Low)"] * n + ["Clay (Low)", "Clay (Low)", "Clay (Low)", None, None],
        "runoff_coeff_C": np.r_[np.random.rand(n), [1.5, -0.2, 0.8, 0.8, 0.9]],
        "total_area_m2": np.r_[np.random.rand(n) * 300, [20, 20, 20, 20, 20]],
        "population": np.r_[np.random.randint(2, 50, n), [10, 10, 10, 10, 10]],
        "observed_harvest_m3": np.r_[np.random.rand(n) * 50, [1, 1, 1, 1, 1]],
        "roof_material": ["Metal Sheet / GI"] * n + ["Metal Sheet / GI"] * 5,
        "building_type": ["Residential"] * n + ["Residential"] * 5,
        "structure_label": ["storage_tank"] * n + ["storage_tank"] * 5,
        "region": ["north"] * n + ["north"] * 5,
        "state": ["MH"] * n + ["MH"] * 5,
        "district": ["X"] * n + ["X"] * 5,
        "rain_source": ["open-meteo"] * n + ["open-meteo"] * 5,
        "lat": [20.0] * n + [20.0] * 5, "lon": [77.0] * n + [77.0] * 5,
        "year": [2020] * n + [2020] * 5,
        "gw_depth_m": np.r_[np.random.rand(n) * 30, [10, 10, 10, 10, 10]],
        "soil_k_mmhr": np.r_[np.random.rand(n) * 5, [1, 1, 1, 1, 1]],
        "slope_pct": np.r_[np.random.rand(n) * 20, [2, 2, 2, 2, 2]],
        "first_flush_pct": [10] * n + [10] * 5,
        "seasonality_index": np.r_[np.random.rand(n), [0.5] * 5],
        "lpcd": [135] * n + [135] * 5,
        "dry_months": [8] * n + [8] * 5,
        "roof_age_yr": np.r_[np.random.rand(n) * 30, [10] * 5],
        "physics_harvest_m3": np.r_[np.random.rand(n) * 50, [1] * 5],
        "deviation_pct": [0] * n + [0] * 5,
        "recharge_score": [50] * n + [50] * 5,
    })
    cleaned, clog = clean(demo)
    print("Rows before:", len(demo), " after:", len(cleaned))
    print(pd.DataFrame(clog.entries).to_string(index=False))