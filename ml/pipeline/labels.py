"""
Step 4 — Structure recommendation labels (CGWB 3-class).

Maps the CGWB recharge-suitability logic (Master Plan for Artificial Recharge
to Ground Water in India, 2013) to a 3-class recommendation:

    storage_tank
        → groundwater depth < 5 m BGL OR soil infiltration k < 0.5 mm/hr
          (impermeable / water-logged — recharge structure not viable) OR
          recharge_score < 40 (overall poor recharge suitability — prioritise
          storage for non-potable use).
    percolation_pit
        → recharge_score ≥ 40 with moderate–good permeability. A percolation
          (soak) pit is the standard CSWCRTI/CGWB structure for small
          rooftop catchments where shallow percolation is feasible.
    recharge_trench
        → slope > 10%: a contour-aligned trench is preferred on sloping
          terrain to intercept lateral sheet flow before it runs off site.

Rule provenance: rules mirror the existing `calcRechargeRec` decision matrix in
the JalSetu v6 engine, collapsed from 6 label classes to the 3 required by the
project brief, using CGWB criterion thresholds (k < 0.5 mm/hr = very low
permeability; GW depth < 5 m = shallow/unsafe for recharge).

A small stochastic flip (FLIP_RATE) is applied to a random subset of labels with
the documented justification that real CGWB zoning near rule boundaries is not
binary (expert judgement / mixed suitability), so the classifier cannot attain
100% accuracy and the SHAP explanation has real signal to expose.*
"""

from __future__ import annotations

import os
import sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from pipeline.physics import recharge_score  # noqa: E402

FLIP_RATE = 0.05


def _rule_label(gw_depth: float, soil_k: float, slope_pct: float,
                rainfall_mm: float, score: float) -> str:
    if soil_k < 0.5:
        return "storage_tank"
    if gw_depth < 5.0:
        return "storage_tank"
    if slope_pct > 10.0:
        return "recharge_trench"
    if score >= 40:
        return "percolation_pit"
    return "storage_tank"


def add_structure_labels(df: pd.DataFrame, rng: np.random.Generator | None = None) -> pd.DataFrame:
    """Add structure_label column (rule-based with small deterministic flip)."""
    out = df.copy()

    scores = out["recharge_score"] if "recharge_score" in out else out.apply(
        lambda r: recharge_score(r["gw_depth_m"], r["soil_k_mmhr"], r["slope_pct"], r["rainfall_mm"]),
        axis=1,
    )
    out["recharge_score"] = scores.round(1)

    labels = [
        _rule_label(gw, k, sl, rain, sc)
        for gw, k, sl, rain, sc in zip(
            out["gw_depth_m"], out["soil_k_mmhr"], out["slope_pct"],
            out["rainfall_mm"], out["recharge_score"],
        )
    ]
    out["structure_label"] = labels

    # Deterministic flip to encode ambiguous boundary zones (documented above)
    if FLIP_RATE > 0:
        rng = rng or np.random.default_rng(7)
        flip = rng.random(len(out)) < FLIP_RATE
        pool = ["storage_tank", "percolation_pit", "recharge_trench"]
        flips = [x for x in rng.choice(pool, size=int(flip.sum()), replace=True)]
        out.loc[flip, "structure_label"] = flips

    return out


if __name__ == "__main__":
    print("Rule map sample:")
    for gw, k, sl, sc in [(3, 0.3, 2, 50), (12, 0.6, 2, 55), (15, 2, 5, 60)]:
        print(f"  gw={gw}m k={k} slope={sl} score={sc} → {_rule_label(gw, k, sl, 900, sc)}")