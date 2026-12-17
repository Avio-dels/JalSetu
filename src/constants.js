// ─── PALETTE ──────────────────────────────────────────────────────────────────
export const C = {
  // Primary brand
  hydroBlue:      "#0F4C81",
  hydroBlueLight: "#1E6BB8",
  hydroBluePale:  "#E8F2FA",
  monsoonBlue:    "#1565C0",
  rainfallBlue:   "#42A5F5",
  aquiferTeal:    "#00A6A6",
  aquiferTealLight: "#26C6C6",
  aquiferTealPale: "#E0F7F7",

  // Neutral
  mistWhite:    "#F0F5FA",
  pureWhite:    "#FFFFFF",
  concreteGrey: "#CBD5E1",
  panelGrey:    "#F4F7FB",
  structGrey:   "#64748B",
  graphite:     "#1E293B",
  darkSlate:    "#0F172A",

  // Semantic
  rechargeGreen:    "#2E7D32",
  rechargeGreenPale:"#E8F5E9",
  soilAmber:        "#D97706",
  soilAmberPale:    "#FFF8E1",
  overflowRed:      "#C62828",
  overflowRedPale:  "#FBE9E7",
  wseViolet:        "#6D28D9",
  wseVioletPale:    "#F3E8FF",
  lightBorder:      "#E2E8F0",
  deepBlue:         "#0A3560",

  // Status
  success: "#2E7D32",
  warning: "#D97706",
  error:   "#C62828",
  info:    "#0F4C81",

  // Shadows
  shadowSm:    "0 1px 2px rgba(15,76,129,0.05)",
  shadowMd:    "0 4px 12px rgba(15,76,129,0.08)",
  shadowLg:    "0 8px 24px rgba(15,76,129,0.12)",
  shadowFocus: "0 0 0 3px rgba(66,165,245,0.25)",
};

// ─── DOMAIN CONSTANTS ─────────────────────────────────────────────────────────
export const RUNOFF_COEFFICIENTS = {
  "RCC / Concrete (Inclined)": { C: 0.90, source: "IS:15797 / Patil 2023" },
  "Metal Sheet / GI":          { C: 0.90, source: "Akhtar 2023" },
  "Asbestos / AC Sheet":       { C: 0.85, source: "Hari 2019" },
  "Mangalore / Clay Tile":     { C: 0.85, source: "Meenakshi 2022" },
  "RCC / Concrete (Flat)":     { C: 0.80, source: "IS:15797" },
  "Asphalt Sheet":             { C: 0.70, source: "Villar-Navascués 2020" },
  "Gravel Roof":               { C: 0.62, source: "Farreny et al. 2011" },
  "Thatch / Non-cemented":     { C: 0.50, source: "Singh & Turkiya 2017" },
};

export const BUILDING_TYPES = {
  "Residential":      { lpcd: 135, nonPotablePct: 0.40 },
  "School / College": { lpcd: 45,  nonPotablePct: 0.60 },
  "Hostel":           { lpcd: 90,  nonPotablePct: 0.45 },
  "Office":           { lpcd: 55,  nonPotablePct: 0.55 },
  "Hospital":         { lpcd: 340, nonPotablePct: 0.30 },
  "Industry":         { lpcd: 30,  nonPotablePct: 0.80 },
};

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Regional monsoon regimes (mirrors ml/config.py MONTHLY_SHARES). Each list is
// the share of annual rainfall per calendar month (Jan → Dec).
const MONTHLY_SHARES = {
  marathwada:       [0.012, 0.008, 0.005, 0.003, 0.010, 0.095, 0.230, 0.260, 0.210, 0.120, 0.030, 0.017],
  west_maharashtra: [0.010, 0.006, 0.004, 0.003, 0.020, 0.130, 0.250, 0.260, 0.180, 0.090, 0.030, 0.017],
  south:            [0.015, 0.010, 0.010, 0.020, 0.040, 0.120, 0.170, 0.150, 0.140, 0.170, 0.100, 0.055],
  north:            [0.020, 0.015, 0.010, 0.005, 0.020, 0.080, 0.220, 0.220, 0.170, 0.080, 0.010, 0.150],
  east:             [0.012, 0.010, 0.008, 0.010, 0.030, 0.130, 0.240, 0.230, 0.180, 0.110, 0.025, 0.015],
  central:          [0.015, 0.010, 0.008, 0.005, 0.015, 0.110, 0.250, 0.260, 0.190, 0.090, 0.020, 0.027],
  gujarat:          [0.010, 0.008, 0.005, 0.003, 0.010, 0.130, 0.270, 0.250, 0.180, 0.060, 0.020, 0.054],
  northeast:        [0.030, 0.050, 0.090, 0.150, 0.180, 0.200, 0.130, 0.090, 0.050, 0.020, 0.007, 0.003],
};

function toMonthlyDist(shares) {
  return MONTH_NAMES.map((month, i) => ({ month, share: shares[i] }));
}

export const MONTHLY_DIST_BY_REGION = Object.fromEntries(
  Object.entries(MONTHLY_SHARES).map(([region, shares]) => [region, toMonthlyDist(shares)])
);
export const MONTHLY_DIST = MONTHLY_DIST_BY_REGION.marathwada;

// District → rainfall region + observed mean seasonality index (fraction of
// annual rain in the 3 wettest consecutive months) from the 6,528-row training
// set. Custom falls back to the legacy default seasonality.
export const DISTRICT_PROFILE = {
  "Amravati":   { region: "marathwada",       seasonality: 0.7942 },
  "Osmanabad":  { region: "marathwada",       seasonality: 0.7028 },
  "Nagpur":     { region: "marathwada",       seasonality: 0.7988 },
  "Pune":       { region: "west_maharashtra", seasonality: 0.7262 },
  "Aurangabad": { region: "marathwada",       seasonality: 0.7537 },
  "Latur":      { region: "marathwada",       seasonality: 0.7069 },
  "Nanded":     { region: "marathwada",       seasonality: 0.7579 },
  "Yavatmal":   { region: "marathwada",       seasonality: 0.7806 },
  "Wardha":     { region: "marathwada",       seasonality: 0.7951 },
  "Chandrapur": { region: "marathwada",       seasonality: 0.7775 },
  "Custom":     { region: "marathwada",       seasonality: null },
};

export function getDistrictProfile(district) {
  return DISTRICT_PROFILE[district] || DISTRICT_PROFILE.Custom;
}

export function getMonthlyDist(district) {
  const { region } = getDistrictProfile(district);
  return MONTHLY_DIST_BY_REGION[region] || MONTHLY_DIST;
}

// ───────────────────────────────────────────────────────────────────────────────
// ML Integration (Objective 5) — FastAPI backend serving the trained models.
// Run `uvicorn ml.app:app --port 8000` to enable ML predictions + SHAP.
export const ML_API = import.meta.env.VITE_ML_API || "http://localhost:8000/api";
export const SEASONALITY_IDX =
  MONTHLY_DIST.map(m => m.share).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0);

export function getSeasonalityIndex(district) {
  return getDistrictProfile(district).seasonality ?? SEASONALITY_IDX;
}

export const GW_ZONES = {
  "Amravati":   { depth: 12, aquifer: "Basalt",   recharge: "Moderate" },
  "Osmanabad":  { depth: 18, aquifer: "Basalt",   recharge: "Moderate" },
  "Nagpur":     { depth: 8,  aquifer: "Alluvial", recharge: "Good" },
  "Pune":       { depth: 10, aquifer: "Mixed",    recharge: "Good" },
  "Aurangabad": { depth: 20, aquifer: "Basalt",   recharge: "Poor" },
  "Latur":      { depth: 22, aquifer: "Basalt",   recharge: "Poor" },
  "Nanded":     { depth: 16, aquifer: "Basalt",   recharge: "Moderate" },
  "Yavatmal":   { depth: 14, aquifer: "Basalt",   recharge: "Moderate" },
  "Wardha":     { depth: 10, aquifer: "Alluvial", recharge: "Good" },
  "Chandrapur": { depth: 7,  aquifer: "Mixed",    recharge: "Good" },
  "Custom":     { depth: null, aquifer: "Unknown", recharge: "Unknown" },
};

export const SOIL_DATA = {
  "Black Cotton Soil":  { k: 0.05, label: "Very Low",  color: "#7B1FA2" },
  "Clay (Low)":         { k: 0.01, label: "Low",        color: C.overflowRed },
  "Clay-Loam (Medium)": { k: 0.50, label: "Medium",     color: C.soilAmber },
  "Laterite":           { k: 1.00, label: "Medium",     color: C.soilAmber },
  "Loam (Medium-High)": { k: 2.00, label: "Med-High",   color: "#558B2F" },
  "Sandy-Loam (High)":  { k: 5.00, label: "High",       color: C.rechargeGreen },
  "Sandy (Very High)":  { k: 15.0, label: "Very High",  color: C.aquiferTeal },
};

// ─── SHARED STYLES (module-level, stable references) ─────────────────────────
export const inputStyle = {
  width: "100%", boxSizing: "border-box", background: C.pureWhite,
  border: `1.5px solid ${C.concreteGrey}`, borderRadius: "10px", color: C.graphite,
  padding: "0.75rem 1rem", fontSize: "1rem", fontFamily: "'IBM Plex Mono', monospace",
  outline: "none", transition: "all 0.15s ease", lineHeight: "1.5",
  WebkitAppearance: "none", MozAppearance: "none",
};
export const inputStyleError = { ...inputStyle, borderColor: C.overflowRed, background: C.overflowRedPale };
export const inputStyleSuccess = { ...inputStyle, borderColor: C.rechargeGreen };

export const selectStyle = {
  ...inputStyle, cursor: "pointer", appearance: "none",
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2364748B' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat", backgroundPosition: "right 1rem center", paddingRight: "3rem",
};

export const labelStyle = {
  display: "block", fontSize: "0.7rem", letterSpacing: "0.08em",
  color: C.structGrey, marginBottom: "0.5rem", textTransform: "uppercase", fontWeight: 600,
};

export const fieldWrap = { marginBottom: "1.25rem" };
export const noteStyle = { fontSize: "0.68rem", color: "#94a3b8", marginTop: "0.35rem", lineHeight: 1.5 };

// Card styles
export const cardStyle = {
  background: C.pureWhite,
  border: `1px solid ${C.lightBorder}`,
  borderRadius: "12px",
  padding: "1.25rem",
  boxShadow: C.shadowSm,
  transition: "box-shadow 0.2s ease, border-color 0.2s ease",
};
export const cardStyleHover = { ...cardStyle, boxShadow: C.shadowMd, borderColor: C.hydroBlue + "40" };

// Button styles
export const btnPrimary = {
  padding: "0.75rem 1.25rem", background: C.hydroBlue, border: "none", borderRadius: "10px",
  color: "#fff", fontFamily: "'IBM Plex Mono', monospace", fontSize: "0.85rem",
  cursor: "pointer", fontWeight: 700, transition: "all 0.15s ease",
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem",
};
export const btnSecondary = {
  ...btnPrimary, background: C.pureWhite, border: `1.5px solid ${C.lightBorder}`, color: C.structGrey,
};
export const btnGhost = {
  ...btnPrimary, background: "transparent", border: "none", color: C.structGrey, padding: "0.5rem 0.75rem",
};
export const btnDanger = {
  ...btnPrimary, background: C.overflowRedPale, border: `1px solid ${C.overflowRed}30`, color: C.overflowRed,
};
