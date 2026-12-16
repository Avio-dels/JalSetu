"""
JalSetu ML — configuration & domain constants.

All parameter ranges, station metadata, and physical constants used to build
the training dataset are defined here with their sources so that every step
of the data pipeline is reproducible and documentable.

Sources
-------
- IS:15797:2008 — Rooftop Rainwater Harvesting Code of Practice (runoff
  coefficients C, first-flush guidance, tank sizing).
- CGWB "Master Plan for Artificial Recharge to Ground Water in India" (2013)
  and CGWB district aquifer maps (groundwater depth categories, recharge
  structure suitability).
- IMD (India Meteorological Department) — district-level normal rainfall
  (30-year average). Fallback table values are the commonly published normal
  values for the listed district headquarters.
- NBSS&LUP (National Bureau of Soil Survey & Land Use Planning) soil maps and
  State Soil Health Card classes — soil type + infiltration-rate association.
- Existing JalSetu v6 engine constants (mirrored here so the ML dataset is
  consistent with the physics tool being augmented).
"""

from __future__ import annotations

import os

# ─── PATHS ────────────────────────────────────────────────────────────────────
ML_ROOT = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.join(ML_ROOT, "data", "raw")
PROCESSED_DIR = os.path.join(ML_ROOT, "data", "processed")
REPORTS_DIR = os.path.join(ML_ROOT, "reports")
PIN_DIR = os.path.join(ML_ROOT, "artifacts")          # models, plots, reports
for _d in (RAW_DIR, PROCESSED_DIR, REPORTS_DIR, PIN_DIR):
    os.makedirs(_d, exist_ok=True)

RANDOM_SEED = 42

# ─── RAINFALL (Open-Meteo archive / IMD fallback) ─────────────────────────────
RAIN_YEAR_START = 2005          # years of real rainfall to fetch
RAIN_YEAR_END = 2021            # inclusive
OPEN_METEO_BASE = "https://archive-api.open-meteo.com/v1/archive"
NETWORK_TIMEOUT_S = 25

# ─── STATIONS: pan-India district headquarters ────────────────────────────────
# Each entry: (district, state, region, aquifer_profile, ~lat, ~lon, IMD normal mm/yr)
# region keys control monthly-rainfall regime, soil profile weights and the
# regional deviation offset in the physics engine.
STATIONS = [
    # ── Marathwada / Deccan basalt plateau ──
    ("Amravati",    "Maharashtra", "marathwada",       "basalt",   20.9333, 77.7500,  870),
    ("Aurangabad",  "Maharashtra", "marathwada",       "basalt",   19.8762, 75.3433,  720),
    ("Latur",       "Maharashtra", "marathwada",       "basalt",   18.4088, 76.5604,  780),
    ("Nanded",      "Maharashtra", "marathwada",       "basalt",   19.1383, 77.3210,  900),
    ("Osmanabad",   "Maharashtra", "marathwada",       "basalt",   18.1500, 76.0500,  760),
    ("Yavatmal",    "Maharashtra", "marathwada",       "basalt",   20.3880, 78.1201,  850),
    ("Chandrapur",  "Maharashtra", "marathwada",       "basalt",   19.9615, 79.2961, 1350),
    ("Nagpur",      "Maharashtra", "marathwada",       "alluvial", 21.1458, 79.0882, 1250),
    ("Wardha",      "Maharashtra", "marathwada",       "alluvial", 20.7453, 78.6022, 1150),
    # ── West Maharashtra / Konkan coast ──
    ("Pune",        "Maharashtra", "west_maharashtra", "mixed",    18.5204, 73.8567,  762),
    ("Nashik",      "Maharashtra", "west_maharashtra", "basalt",   19.9975, 73.7898,  850),
    ("Solapur",     "Maharashtra", "west_maharashtra", "basalt",   17.6599, 75.9064,  650),
    ("Ratnagiri",   "Maharashtra", "west_maharashtra", "laterite", 16.9902, 73.3121, 3100),
    ("Kolhapur",    "Maharashtra", "west_maharashtra", "laterite", 16.7050, 74.2433, 1050),
    ("Mumbai",      "Maharashtra", "west_maharashtra", "laterite", 19.0760, 72.8777, 2400),
    # ── South India ──
    ("Bengaluru",   "Karnataka",   "south",            "hard_rock",12.9716, 77.5946,  850),
    ("Mangaluru",   "Karnataka",   "south",            "laterite", 12.9141, 74.8560, 3600),
    ("Hyderabad",   "Telangana",   "south",            "hard_rock",17.3850, 78.4867,  900),
    ("Chennai",     "Tamil Nadu",  "south",            "alluvial", 13.0827, 80.2707, 1400),
    ("Coimbatore",  "Tamil Nadu",  "south",            "hard_rock",11.0168, 76.9558,  520),
    ("Madurai",     "Tamil Nadu",  "south",            "hard_rock", 9.9252, 78.1198,  800),
    ("Tiruchirappalli", "Tamil Nadu", "south",         "alluvial", 10.7905, 78.7047,  800),
    ("Thiruvananthapuram", "Kerala", "south",          "laterite",  8.5241, 76.9366, 1850),
    ("Vijayawada",  "Andhra Pradesh", "south",         "alluvial", 16.5062, 80.6480,  950),
    ("Visakhapatnam", "Andhra Pradesh", "south",       "hard_rock",17.6868, 83.2185, 1100),
    # ── North India ──
    ("New Delhi",   "Delhi",       "north",            "alluvial", 28.6139, 77.2090,  800),
    ("Jaipur",      "Rajasthan",   "north",            "hard_rock",26.9124, 75.7873,  650),
    ("Jodhpur",     "Rajasthan",   "north",            "hard_rock",26.2389, 73.0243,  320),
    ("Lucknow",     "Uttar Pradesh", "north",          "alluvial", 26.8467, 80.9462, 1000),
    ("Varanasi",    "Uttar Pradesh", "north",          "alluvial", 25.3176, 82.9739, 1050),
    ("Chandigarh",  "Chandigarh",  "north",            "alluvial", 30.7333, 76.7794, 1100),
    ("Amritsar",    "Punjab",      "north",            "alluvial", 31.6340, 74.8723,  700),
    ("Dehradun",    "Uttarakhand", "north",            "mixed",    30.3165, 78.0322, 2100),
    # ── East India ──
    ("Kolkata",     "West Bengal", "east",             "alluvial", 22.5726, 88.3639, 1600),
    ("Siliguri",    "West Bengal", "east",             "alluvial", 26.7271, 88.3953, 3300),
    ("Patna",       "Bihar",       "east",             "alluvial", 25.5941, 85.1376, 1200),
    ("Ranchi",      "Jharkhand",   "east",             "laterite", 23.3441, 85.3096, 1450),
    ("Bhubaneswar", "Odisha",      "east",             "alluvial", 20.2961, 85.8245, 1550),
    ("Guwahati",    "Assam",       "east",             "alluvial", 26.1445, 91.7362, 1700),
    # ── Central India ──
    ("Bhopal",      "Madhya Pradesh", "central",       "hard_rock",23.2599, 77.4126, 1150),
    ("Indore",      "Madhya Pradesh", "central",       "hard_rock",22.7196, 75.8577, 1000),
    ("Jabalpur",    "Madhya Pradesh", "central",       "mixed",    23.1815, 79.9864, 1400),
    ("Raipur",      "Chhattisgarh",   "central",       "mixed",    21.2514, 81.6296, 1450),
    # ── Gujarat / arid-west ──
    ("Ahmedabad",   "Gujarat",     "gujarat",          "alluvial", 23.0225, 72.5714,  750),
    ("Rajkot",      "Gujarat",     "gujarat",          "hard_rock",22.3039, 70.8022,  550),
    ("Surat",       "Gujarat",     "gujarat",          "alluvial", 21.1702, 72.8311, 1500),
    # ── Northeast ──
    ("Shillong",    "Meghalaya",   "northeast",        "laterite", 25.5788, 91.8933, 2500),
    ("Agartala",    "Tripura",     "northeast",        "alluvial", 23.8315, 91.2868, 2100),
    ("Imphal",      "Manipur",     "northeast",        "mixed",    24.8170, 93.9368, 1300),
]

# Regions used across the pipeline
REGIONS = sorted({s[2] for s in STATIONS})


# ─── ROOF MATERIALS (IS:15797 + peer-reviewed runoff coefficients) ───────────
# Mirrors RUNOFF_COEFFICIENTS in src/App.jsx so ML inputs match the physics tool.
ROOF_MATERIALS = {
    "RCC / Concrete (Inclined)": {"C": 0.90, "source": "IS:15797 / Patil 2023"},
    "Metal Sheet / GI":          {"C": 0.90, "source": "Akhtar 2023"},
    "Asbestos / AC Sheet":       {"C": 0.85, "source": "Hari 2019"},
    "Mangalore / Clay Tile":     {"C": 0.85, "source": "Meenakshi 2022"},
    "RCC / Concrete (Flat)":     {"C": 0.80, "source": "IS:15797"},
    "Asphalt Sheet":             {"C": 0.70, "source": "Villar-Navascués 2020"},
    "Gravel Roof":               {"C": 0.62, "source": "Farreny et al. 2011"},
    "Thatch / Non-cemented":     {"C": 0.50, "source": "Singh & Turkiya 2017"},
}

# Region → plausible roof-material weights (industrial metal-heavy in west,
# clay tile common in south, RCC dominant in urban north/central).
ROOF_MATERIAL_WEIGHTS = {
    "marathwada":       {"RCC / Concrete (Flat)": 0.45, "RCC / Concrete (Inclined)": 0.20,
                         "Metal Sheet / GI": 0.15, "Asbestos / AC Sheet": 0.10, "Mangalore / Clay Tile": 0.05,
                         "Asphalt Sheet": 0.02, "Gravel Roof": 0.01, "Thatch / Non-cemented": 0.02},
    "west_maharashtra": {"RCC / Concrete (Flat)": 0.50, "RCC / Concrete (Inclined)": 0.20,
                         "Metal Sheet / GI": 0.13, "Mangalore / Clay Tile": 0.07,
                         "Asphalt Sheet": 0.03, "Gravel Roof": 0.02, "Thatch / Non-cemented": 0.03,
                         "Asbestos / AC Sheet": 0.02},
    "south":            {"RCC / Concrete (Flat)": 0.38, "Mangalore / Clay Tile": 0.28,
                         "RCC / Concrete (Inclined)": 0.15, "Metal Sheet / GI": 0.08,
                         "Asphalt Sheet": 0.03, "Gravel Roof": 0.02, "Thatch / Non-cemented": 0.03,
                         "Asbestos / AC Sheet": 0.03},
    "north":            {"RCC / Concrete (Flat)": 0.52, "RCC / Concrete (Inclined)": 0.18,
                         "Metal Sheet / GI": 0.10, "Asphalt Sheet": 0.08,
                         "Mangalore / Clay Tile": 0.04, "Gravel Roof": 0.03,
                         "Thatch / Non-cemented": 0.03, "Asbestos / AC Sheet": 0.02},
    "east":             {"RCC / Concrete (Flat)": 0.50, "RCC / Concrete (Inclined)": 0.15,
                         "Metal Sheet / GI": 0.12, "Thatch / Non-cemented": 0.08,
                         "Asphalt Sheet": 0.05, "Mangalore / Clay Tile": 0.04,
                         "Asbestos / AC Sheet": 0.03, "Gravel Roof": 0.03},
    "central":          {"RCC / Concrete (Flat)": 0.48, "RCC / Concrete (Inclined)": 0.17,
                         "Metal Sheet / GI": 0.13, "Asbestos / AC Sheet": 0.06,
                         "Asphalt Sheet": 0.05, "Mangalore / Clay Tile": 0.04,
                         "Gravel Roof": 0.03, "Thatch / Non-cemented": 0.04},
    "gujarat":          {"RCC / Concrete (Flat)": 0.45, "RCC / Concrete (Inclined)": 0.18,
                         "Metal Sheet / GI": 0.14, "Asphalt Sheet": 0.08,
                         "Thatch / Non-cemented": 0.05, "Mangalore / Clay Tile": 0.04,
                         "Asbestos / AC Sheet": 0.03, "Gravel Roof": 0.03},
    "northeast":        {"RCC / Concrete (Flat)": 0.30, "RCC / Concrete (Inclined)": 0.12,
                         "Metal Sheet / GI": 0.16, "Thatch / Non-cemented": 0.18,
                         "Gravel Roof": 0.08, "Mangalore / Clay Tile": 0.06,
                         "Asphalt Sheet": 0.05, "Asbestos / AC Sheet": 0.05},
}

# ─── FIRST-FLUSH (IS:15797 clause 5.2 — 10% recommended) ──────────────────────
FIRST_FLUSH_RANGE = (5, 15)          # %

# ─── BUILDING TYPES (IS:1172 LPCD norms), mirrors BUILDING_TYPES in App.jsx ──
BUILDING_TYPES = {
    "Residential":      {"lpcd": 135, "nonPotablePct": 0.40},
    "School / College": {"lpcd": 45,  "nonPotablePct": 0.60},
    "Hostel":           {"lpcd": 90,  "nonPotablePct": 0.45},
    "Office":           {"lpcd": 55,  "nonPotablePct": 0.55},
    "Hospital":         {"lpcd": 340, "nonPotablePct": 0.30},
    "Industry":         {"lpcd": 30,  "nonPotablePct": 0.80},
}

# ─── SOIL TYPES (NBSS&LUP / CGWB infiltration classes) ───────────────────────
# k = typical vertical infiltration rate mm/hr. Mirrors SOIL_DATA in App.jsx.
SOIL_TYPES = {
    "Black Cotton Soil":  {"k": 0.05, "label": "Very Low"},
    "Clay (Low)":         {"k": 0.01, "label": "Low"},
    "Clay-Loam (Medium)": {"k": 0.50, "label": "Medium"},
    "Laterite":           {"k": 1.00, "label": "Medium"},
    "Loam (Medium-High)": {"k": 2.00, "label": "Med-High"},
    "Sandy-Loam (High)":  {"k": 5.00, "label": "High"},
    "Sandy (Very High)":  {"k": 15.0, "label": "Very High"},
}

# Region → probable soil composition (used to weight synthetic soil draws).
SOIL_REGION_WEIGHTS = {
    "marathwada":       {"Black Cotton Soil": 0.42, "Clay (Low)": 0.15, "Clay-Loam (Medium)": 0.20,
                         "Laterite": 0.05, "Loam (Medium-High)": 0.10, "Sandy-Loam (High)": 0.06,
                         "Sandy (Very High)": 0.02},
    "west_maharashtra": {"Laterite": 0.25, "Clay-Loam (Medium)": 0.25, "Black Cotton Soil": 0.20,
                         "Loam (Medium-High)": 0.15, "Clay (Low)": 0.08, "Sandy-Loam (High)": 0.05,
                         "Sandy (Very High)": 0.02},
    "south":            {"Laterite": 0.25, "Clay-Loam (Medium)": 0.20, "Loam (Medium-High)": 0.18,
                         "Sandy-Loam (High)": 0.15, "Sandy (Very High)": 0.08, "Clay (Low)": 0.08,
                         "Black Cotton Soil": 0.06},
    "north":            {"Clay-Loam (Medium)": 0.30, "Loam (Medium-High)": 0.22, "Sandy-Loam (High)": 0.18,
                         "Clay (Low)": 0.14, "Sandy (Very High)": 0.08, "Laterite": 0.04,
                         "Black Cotton Soil": 0.04},
    "east":             {"Clay-Loam (Medium)": 0.28, "Loam (Medium-High)": 0.20, "Sandy-Loam (High)": 0.14,
                         "Clay (Low)": 0.18, "Laterite": 0.10, "Sandy (Very High)": 0.06,
                         "Black Cotton Soil": 0.04},
    "central":          {"Black Cotton Soil": 0.32, "Clay-Loam (Medium)": 0.25, "Loam (Medium-High)": 0.18,
                         "Clay (Low)": 0.12, "Laterite": 0.06, "Sandy-Loam (High)": 0.05,
                         "Sandy (Very High)": 0.02},
    "gujarat":          {"Sandy (Very High)": 0.25, "Sandy-Loam (High)": 0.25, "Clay-Loam (Medium)": 0.20,
                         "Loam (Medium-High)": 0.12, "Clay (Low)": 0.10, "Laterite": 0.04,
                         "Black Cotton Soil": 0.04},
    "northeast":        {"Laterite": 0.30, "Clay-Loam (Medium)": 0.25, "Loam (Medium-High)": 0.20,
                         "Clay (Low)": 0.12, "Sandy-Loam (High)": 0.07, "Black Cotton Soil": 0.03,
                         "Sandy (Very High)": 0.03},
}

# Aquifer profile → groundwater depth distribution (m BGL, log-normal mu/sigma)
GW_DEPTH_PROFILE = {
    "basalt":     (2.6, 0.45),   # 13–40 m, hard-rock aquifer
    "alluvial":   (1.9, 0.35),   # 5–15 m
    "laterite":   (2.0, 0.35),   # 6–18 m
    "hard_rock":  (2.7, 0.45),   # 15–45 m, peninsular gneiss
    "mixed":      (2.2, 0.40),   # 8–28 m
}

# ─── SLOPE DISTRIBUTION (beta params per region class) ────────────────────────
# alpha, beta for scipy beta distribution; higher alpha = flatter terrain.
SLOPE_BETA = {"flat": (3.0, 14.0), "rolling": (1.8, 11.0), "hilly": (1.2, 7.0)}
REGION_TERRAIN = {
    "marathwada": "rolling", "west_maharashtra": "rolling", "south": "rolling",
    "north": "flat", "east": "flat", "central": "rolling", "gujarat": "flat",
    "northeast": "hilly",
}

# ─── MONTHLY RAINFALL REGIMES (share of annual rainfall per calendar month) ───
# Used to derive seasonality_index = fraction of annual rain falling in the
# 3 wettest consecutive months (higher = more monsoon-concentrated).
MONTHLY_SHARES = {
    "marathwada":       [0.012, 0.008, 0.005, 0.003, 0.010, 0.095, 0.230, 0.260, 0.210, 0.120, 0.030, 0.017],
    "west_maharashtra": [0.010, 0.006, 0.004, 0.003, 0.020, 0.130, 0.250, 0.260, 0.180, 0.090, 0.030, 0.017],
    "south":            [0.015, 0.010, 0.010, 0.020, 0.040, 0.120, 0.170, 0.150, 0.140, 0.170, 0.100, 0.055],
    "north":            [0.020, 0.015, 0.010, 0.005, 0.020, 0.080, 0.220, 0.220, 0.170, 0.080, 0.010, 0.150],
    "east":             [0.012, 0.010, 0.008, 0.010, 0.030, 0.130, 0.240, 0.230, 0.180, 0.110, 0.025, 0.015],
    "central":          [0.015, 0.010, 0.008, 0.005, 0.015, 0.110, 0.250, 0.260, 0.190, 0.090, 0.020, 0.027],
    "gujarat":          [0.010, 0.008, 0.005, 0.003, 0.010, 0.130, 0.270, 0.250, 0.180, 0.060, 0.020, 0.054],
    "northeast":        [0.030, 0.050, 0.090, 0.150, 0.180, 0.200, 0.130, 0.090, 0.050, 0.020, 0.007, 0.003],
}

# ─── DRY MONTHS (count of months < ~40 mm equivalent runoff) per region ───────
DRY_MONTHS_BY_REGION = {
    "marathwada": (6, 9), "west_maharashtra": (4, 8), "south": (4, 7),
    "north": (5, 9), "east": (3, 6), "central": (5, 9), "gujarat": (7, 10),
    "northeast": (1, 4),
}

# ─── BUILDING/TOTAL AREA DISTRIBUTION ─────────────────────────────────────────
AREA_LOGNORM_MU, AREA_LOGNORM_SIGMA = 4.6, 0.65     # median ~100 m², range 20–800
AREA_MIN, AREA_MAX = 20, 800

POP_LOGNORM_MU, POP_LOGNORM_SIGMA = 2.6, 0.9        # median ~13, range 2–500
POP_MIN, POP_MAX = 2, 500

# ─── DEVIATION MODEL (physics → observed harvest) ─────────────────────────────
# observed = physics × (1 + soil_loss + degradation + overflow + regional + ε)
# The physics formula V=R·A·C·(1−FF)/1000 uses a FIXED C per material; real
# world harvest deviates from it for the reasons below. These deviations are
# the systematic signal the ML model learns (and fixed-C physics cannot).

SOIL_DEVIATION_COEF = 0.018          # −k-scaled loss as runoff contacts ground
REGIONAL_OFFSET = {
    "marathwada":       -0.055,       # Deccan basalt measured runoff < generic C (Patil 2023)
    "west_maharashtra":  0.010,
    "south":            -0.020,
    "north":            -0.005,
    "east":              0.000,
    "central":          -0.030,
    "gujarat":           0.020,
    "northeast":        -0.045,       # intense SW monsoon causes overflow losses
}
SEASONAL_OVERFLOW_COEF = 0.16        # applied above seasonality threshold
SEASONALITY_THRESHOLD = 0.55
ROOF_AGE_OFFSETS = {0: 0.00, 8: -0.03, 15: -0.06, 25: -0.10}   # degradation by age yr
ROOF_AGE_RANGE = (0, 35)
MEASUREMENT_NOISE_STD = 0.03         # ε ~ N(0, 0.03)

# ─── STRUCTURE LABELS (CGWB 3-class) ──────────────────────────────────────────
STRUCTURE_LABELS = ["storage_tank", "percolation_pit", "recharge_trench"]

RESIDENTIAL_SHARE = 0.58              # target class balance guard (never exact)