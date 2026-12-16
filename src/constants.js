// ─── PALETTE ──────────────────────────────────────────────────────────────────
export const C = {
  hydroBlue:    "#0F4C81",
  monsoonBlue:  "#1565C0",
  rainfallBlue: "#42A5F5",
  aquiferTeal:  "#00A6A6",
  mistWhite:    "#F0F5FA",
  pureWhite:    "#FFFFFF",
  concreteGrey: "#CBD5E1",
  panelGrey:    "#F4F7FB",
  structGrey:   "#64748B",
  graphite:     "#1E293B",
  rechargeGreen:"#2E7D32",
  soilAmber:    "#D97706",
  overflowRed:  "#C62828",
  wseViolet:    "#6D28D9",
  lightBorder:  "#E2E8F0",
  deepBlue:     "#0A3560",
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

export const MONTHLY_DIST = [
  { month: "Jan", share: 0.012 }, { month: "Feb", share: 0.008 },
  { month: "Mar", share: 0.005 }, { month: "Apr", share: 0.003 },
  { month: "May", share: 0.010 }, { month: "Jun", share: 0.095 },
  { month: "Jul", share: 0.230 }, { month: "Aug", share: 0.260 },
  { month: "Sep", share: 0.210 }, { month: "Oct", share: 0.120 },
  { month: "Nov", share: 0.030 }, { month: "Dec", share: 0.017 },
];

// ───────────────────────────────────────────────────────────────────────────────
// ML Integration (Objective 5) — FastAPI backend serving the trained models.
// Run `uvicorn ml.app:app --port 8000` to enable ML predictions + SHAP.
export const ML_API = "http://localhost:8000/api";
export const SEASONALITY_IDX =
  MONTHLY_DIST.map(m => m.share).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0);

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
  border: `1.5px solid ${C.concreteGrey}`, borderRadius: "8px", color: C.graphite,
  padding: "0.65rem 0.9rem", fontSize: "1rem", fontFamily: "'IBM Plex Mono', monospace",
  outline: "none", transition: "border-color 0.15s", lineHeight: "1.5",
  WebkitAppearance: "none", MozAppearance: "none",
};
export const selectStyle = {
  ...inputStyle, cursor: "pointer", appearance: "none",
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2364748B' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat", backgroundPosition: "right 0.9rem center", paddingRight: "2.5rem",
};
export const labelStyle = {
  display: "block", fontSize: "0.72rem", letterSpacing: "0.06em",
  color: C.structGrey, marginBottom: "0.4rem", textTransform: "uppercase", fontWeight: 700,
};
export const fieldWrap = { marginBottom: "1.15rem" };
export const noteStyle = { fontSize: "0.68rem", color: "#94a3b8", marginTop: "0.28rem", lineHeight: 1.5 };
