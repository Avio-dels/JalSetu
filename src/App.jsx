import { useState, useEffect, useCallback, useRef, memo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, ReferenceLine, CartesianGrid,
} from "recharts";
import HelpModal from "./components/HelpModal";
import LocationPicker from "./components/LocationPicker";
import { generatePDFReport } from "./utils/generatePDF";

// ─── PALETTE ──────────────────────────────────────────────────────────────────
const C = {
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

// ─── CONSTANTS ────────────────────────────────────────────────────────────────
const RUNOFF_COEFFICIENTS = {
  "RCC / Concrete (Inclined)": { C: 0.90, source: "IS:15797 / Patil 2023" },
  "Metal Sheet / GI":          { C: 0.90, source: "Akhtar 2023" },
  "Asbestos / AC Sheet":       { C: 0.85, source: "Hari 2019" },
  "Mangalore / Clay Tile":     { C: 0.85, source: "Meenakshi 2022" },
  "RCC / Concrete (Flat)":     { C: 0.80, source: "IS:15797" },
  "Asphalt Sheet":             { C: 0.70, source: "Villar-Navascués 2020" },
  "Gravel Roof":               { C: 0.62, source: "Farreny et al. 2011" },
  "Thatch / Non-cemented":     { C: 0.50, source: "Singh & Turkiya 2017" },
};

const BUILDING_TYPES = {
  "Residential":      { lpcd: 135, nonPotablePct: 0.40 },
  "School / College": { lpcd: 45,  nonPotablePct: 0.60 },
  "Hostel":           { lpcd: 90,  nonPotablePct: 0.45 },
  "Office":           { lpcd: 55,  nonPotablePct: 0.55 },
  "Hospital":         { lpcd: 340, nonPotablePct: 0.30 },
  "Industry":         { lpcd: 30,  nonPotablePct: 0.80 },
};

const MONTHLY_DIST = [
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
const ML_API = "http://localhost:8000/api";
const SEASONALITY_IDX =
  MONTHLY_DIST.map(m => m.share).sort((a, b) => b - a).slice(0, 3).reduce((s, x) => s + x, 0);

const GW_ZONES = {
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

const SOIL_DATA = {
  "Black Cotton Soil":  { k: 0.05, label: "Very Low",  color: "#7B1FA2" },
  "Clay (Low)":         { k: 0.01, label: "Low",        color: C.overflowRed },
  "Clay-Loam (Medium)": { k: 0.50, label: "Medium",     color: C.soilAmber },
  "Laterite":           { k: 1.00, label: "Medium",     color: C.soilAmber },
  "Loam (Medium-High)": { k: 2.00, label: "Med-High",   color: "#558B2F" },
  "Sandy-Loam (High)":  { k: 5.00, label: "High",       color: C.rechargeGreen },
  "Sandy (Very High)":  { k: 15.0, label: "Very High",  color: C.aquiferTeal },
};

// ─── CALCULATION ENGINE ───────────────────────────────────────────────────────
function calcMultiBlockRunoff(blocks, rain, ffFactor) {
  return blocks.reduce((sum, b) => {
    const area  = Math.max((parseFloat(b.length) || 0) * (parseFloat(b.width) || 0), 0);
    const coeff = RUNOFF_COEFFICIENTS[b.roofType]?.C || 0.80;
    return sum + (rain * area * coeff * (1 - ffFactor)) / 1000;
  }, 0);
}

function calcMonthlyRunoff(rain, area, coeff, ffFactor) {
  const rows = MONTHLY_DIST.map(({ month, share }) => {
    const monthRain = rain * share;
    const rawRunoff = monthRain * area * coeff / 1000;
    const ff = share > 0.02 ? ffFactor : 0;
    return { month, rainfall: +monthRain.toFixed(1), runoff: +(rawRunoff * (1 - ff)).toFixed(3) };
  });
  const annualRunoff = rain * area * coeff * (1 - ffFactor) / 1000;
  const sumFirst11 = rows.slice(0, 11).reduce((s, r) => s + r.runoff, 0);
  rows[11].runoff = +Math.max(annualRunoff - sumFirst11, 0).toFixed(3);
  return rows;
}

function calcWaterBalance(monthlyRunoff, dailyDemand, tankCap) {
  let storage = 0;
  return monthlyRunoff.map(({ month, runoff }) => {
    const demand    = +(dailyDemand * 30.44).toFixed(3);
    const available = storage + runoff;
    const met       = +Math.min(demand, available).toFixed(3);
    const deficit   = +Math.max(demand - available, 0).toFixed(3);
    storage         = +Math.min(Math.max(available - demand, 0), tankCap).toFixed(3);
    return { month, inflow: +runoff.toFixed(2), demand: +demand.toFixed(2), storage, deficit, met };
  });
}

function calcWSE(wb) {
  const totalMet    = wb.reduce((s, m) => s + m.met, 0);
  const totalDemand = wb.reduce((s, m) => s + m.demand, 0);
  return totalDemand > 0 ? +((totalMet / totalDemand) * 100).toFixed(1) : 0;
}

function calcReliability(wb) {
  const daysMet = wb.reduce((s, m) =>
    s + (m.deficit === 0 ? 30.44 : (m.met / (m.demand || 1)) * 30.44), 0);
  return +Math.min((daysMet / 365) * 100, 100).toFixed(1);
}

function calcRatioTank(annualRunoff, annualDemand) {
  if (!annualDemand || annualDemand <= 0) return Math.max(Math.round(annualRunoff * 0.3 / 5) * 5, 5);
  const r = annualRunoff / annualDemand;
  let s;
  if (r >= 2)        s = Math.round(annualDemand * 0.15 / 5) * 5;
  else if (r >= 1)   s = Math.round(annualDemand * 0.25 / 5) * 5;
  else if (r >= 0.5) s = Math.round(annualRunoff * 0.30 / 5) * 5;
  else               s = Math.round(annualRunoff * 0.50 / 5) * 5;
  return Math.max(s, 5);
}

function calcDryPeriodTank(pop, lpcd, dryMonths) {
  return Math.max(Math.round((dryMonths * 30.44 * pop * lpcd * 0.001 * 0.4) / 5) * 5, 5);
}

function calcPeakFlow(area, coeff, rain) {
  const I_hr = (rain * 0.260) / 30;
  return +(coeff * I_hr * (area / 10000) / 36).toFixed(5);
}

function calcPipeDia(peakFlow_m3s) {
  const n = 0.010;
  for (const d of [75, 100, 110, 150, 200, 250]) {
    const R = (d / 1000) / 4;
    const V = (1 / n) * Math.pow(R, 2/3) * Math.pow(0.01, 0.5);
    const Q = (Math.PI / 4) * Math.pow(d / 1000, 2) * V * 0.5;
    if (Q >= peakFlow_m3s) return d;
  }
  return 250;
}

function calcRechargeScore(gwDepth, soilKey, slope, rain) {
  let s = 0;
  if (gwDepth > 20) s += 30; else if (gwDepth > 10) s += 20; else if (gwDepth > 5) s += 10; else s += 5;
  const k = SOIL_DATA[soilKey]?.k || 1;
  if (k > 5) s += 30; else if (k > 1) s += 20; else if (k > 0.1) s += 10; else s += 3;
  if (rain > 800) s += 25; else if (rain > 500) s += 15; else s += 5;
  if (slope < 2) s += 15; else if (slope < 5) s += 10; else if (slope < 10) s += 5;
  return Math.min(s, 100);
}

function calcRechargeRec(score, gwDepth, soilKey, slope) {
  const k = SOIL_DATA[soilKey]?.k || 1;
  if (gwDepth < 5)  return { type: "Recharge Shaft",         priority: "HIGH",    reason: "Shallow water table — shaft recharge most effective", dim: "Dia: 0.5m, Depth: 3–5m, Gravel fill: 2m" };
  if (k < 0.1)      return { type: "Storage Tank Only",      priority: "STORAGE", reason: "Very low permeability — recharge not viable",          dim: "No recharge structure required" };
  if (slope > 10)   return { type: "Recharge Trench",        priority: "MEDIUM",  reason: "High slope — trench along contour captures runoff",     dim: "Width: 0.6m, Depth: 1m, Length: 3–5m" };
  if (score >= 70)  return { type: "Recharge Pit + Storage", priority: "HIGH",    reason: "Excellent — dual system maximises groundwater recharge", dim: "Pit: 1.5×1.5×2m deep, Gravel fill: 1.2m" };
  if (score >= 40)  return { type: "Recharge Pit",           priority: "MEDIUM",  reason: "Moderate suitability — pit recharge recommended",       dim: "1×1×1.5m deep, Gravel fill: 1m" };
  return              { type: "Storage Tank",                priority: "STORAGE", reason: "Poor recharge conditions — prioritise storage",          dim: "No recharge structure recommended" };
}

function calcDesignParams(totalArea, tankSize, weightedC, rain) {
  const firstFlushVol = +(totalArea / 40).toFixed(1);
  const x = Math.cbrt(Math.max(tankSize, 1) / 3);
  const tankL = +(2 * x).toFixed(1), tankB = +(x).toFixed(1), tankD = +(1.5 * x).toFixed(1);
  const filterArea = +(Math.max(totalArea / 50, 0.5)).toFixed(2);
  const filterDia  = +(Math.sqrt(filterArea / Math.PI) * 2).toFixed(2);
  const peakFlow   = calcPeakFlow(totalArea, weightedC, rain);
  const pipeDia    = calcPipeDia(peakFlow);
  const R          = (pipeDia / 1000) / 4;
  const velocity   = +((1 / 0.010) * Math.pow(R, 2/3) * Math.pow(0.01, 0.5)).toFixed(2);
  return { firstFlushVol, tankL, tankB, tankD, filterArea, filterDia, peakFlow, pipeDia, velocity };
}

// ─── SHARED STYLES (module-level, stable references) ─────────────────────────
const inputStyle = {
  width: "100%", boxSizing: "border-box", background: C.pureWhite,
  border: `1.5px solid ${C.concreteGrey}`, borderRadius: "8px", color: C.graphite,
  padding: "0.65rem 0.9rem", fontSize: "1rem", fontFamily: "'IBM Plex Mono', monospace",
  outline: "none", transition: "border-color 0.15s", lineHeight: "1.5",
  WebkitAppearance: "none", MozAppearance: "none",
};
const selectStyle = {
  ...inputStyle, cursor: "pointer", appearance: "none",
  backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2364748B' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
  backgroundRepeat: "no-repeat", backgroundPosition: "right 0.9rem center", paddingRight: "2.5rem",
};
const labelStyle = {
  display: "block", fontSize: "0.72rem", letterSpacing: "0.06em",
  color: C.structGrey, marginBottom: "0.4rem", textTransform: "uppercase", fontWeight: 700,
};
const fieldWrap = { marginBottom: "1.15rem" };
const noteStyle = { fontSize: "0.68rem", color: "#94a3b8", marginTop: "0.28rem", lineHeight: 1.5 };

// ─── STABLE PRIMITIVE ATOMS — defined at module level so identity never changes ──

// The KEY insight: this component manages its own string state completely.
// Parent only receives updates via onCommit when user finishes or types a valid number.
// No syncing back from parent → no re-mount → keyboard stays open.
const StableInput = memo(function StableInput({ initialValue, onCommit, suffix, placeholder }) {
  const [val, setVal] = useState(String(initialValue ?? ""));

  const onChange = useCallback((e) => {
    const raw = e.target.value;
    setVal(raw);
    // propagate numeric immediately so live preview updates
    const n = parseFloat(raw);
    if (!isNaN(n)) onCommit(n);
  }, [onCommit]);

  const onBlur = useCallback((e) => {
    const n = parseFloat(e.target.value);
    if (isNaN(n)) {
      setVal(String(initialValue ?? ""));
      onCommit(parseFloat(initialValue) || 0);
    }
  }, [initialValue, onCommit]);

  return (
    <div style={{ position: "relative" }}>
      <input
        type="text"
        inputMode="decimal"
        value={val}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        style={{ ...inputStyle, paddingRight: suffix ? "2.8rem" : inputStyle.padding }}
        onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
      />
      {suffix && (
        <span style={{
          position: "absolute", right: "0.8rem", top: "50%", transform: "translateY(-50%)",
          fontSize: "0.75rem", color: C.structGrey, pointerEvents: "none",
        }}>{suffix}</span>
      )}
    </div>
  );
});

// Generic select atom
const StableSelect = memo(function StableSelect({ value, onChange, options }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} style={selectStyle}
      onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
      onBlur={e => { e.target.style.borderColor = C.concreteGrey; }}>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
});

// ─── ROOF BLOCK — fully isolated, stable, defined at module level ─────────────
// Each field has its own local string state. Parent gets updates via stable callbacks.
// No re-keying, no index-based keys, no parent state leaking back in.
const RoofBlockRow = memo(function RoofBlockRow({ blockId, initialLength, initialWidth, initialRoofType, onUpdate, onRemove, canRemove, index }) {
  const [length, setLength] = useState(String(initialLength ?? ""));
  const [width,  setWidth]  = useState(String(initialWidth  ?? ""));

  const onLenChange = useCallback((e) => {
    const raw = e.target.value;
    setLength(raw);
    const n = parseFloat(raw);
    if (!isNaN(n) && n > 0) onUpdate(blockId, "length", n);
  }, [blockId, onUpdate]);

  const onWidChange = useCallback((e) => {
    const raw = e.target.value;
    setWidth(raw);
    const n = parseFloat(raw);
    if (!isNaN(n) && n > 0) onUpdate(blockId, "width", n);
  }, [blockId, onUpdate]);

  const onLenBlur = useCallback(() => {
    const n = parseFloat(length);
    if (isNaN(n) || n <= 0) { setLength(String(initialLength)); onUpdate(blockId, "length", initialLength); }
  }, [length, initialLength, blockId, onUpdate]);

  const onWidBlur = useCallback(() => {
    const n = parseFloat(width);
    if (isNaN(n) || n <= 0) { setWidth(String(initialWidth)); onUpdate(blockId, "width", initialWidth); }
  }, [width, initialWidth, blockId, onUpdate]);

  const onRoofChange = useCallback((e) => {
    onUpdate(blockId, "roofType", e.target.value);
  }, [blockId, onUpdate]);

  const handleRemove = useCallback(() => onRemove(blockId), [blockId, onRemove]);

  const area  = (parseFloat(length) || 0) * (parseFloat(width) || 0);
  const coeff = RUNOFF_COEFFICIENTS[initialRoofType]?.C ?? 0.80;

  return (
    <div style={{
      background: C.pureWhite, border: `1.5px solid ${C.lightBorder}`,
      borderRadius: "10px", padding: "1rem 1.1rem", marginBottom: "0.85rem",
      boxShadow: "0 1px 4px rgba(15,76,129,0.05)",
    }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div style={{
            width: "28px", height: "28px", borderRadius: "7px",
            background: C.hydroBlue, color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.8rem", fontWeight: 700, flexShrink: 0,
          }}>{index + 1}</div>
          <span style={{ fontSize: "0.82rem", fontWeight: 700, color: C.graphite }}>Block {index + 1}</span>
          {area > 0 && (
            <span style={{
              fontSize: "0.68rem", background: `${C.hydroBlue}12`, color: C.hydroBlue,
              border: `1px solid ${C.hydroBlue}25`, borderRadius: "100px",
              padding: "0.1rem 0.55rem", fontWeight: 700,
            }}>{area.toFixed(0)} m²</span>
          )}
        </div>
        {canRemove && (
          <button onClick={handleRemove} style={{
            background: `${C.overflowRed}0f`, border: `1px solid ${C.overflowRed}30`,
            borderRadius: "6px", cursor: "pointer", color: C.overflowRed,
            fontSize: "0.75rem", padding: "0.3rem 0.65rem", fontWeight: 600,
          }}>Remove</button>
        )}
      </div>

      {/* Dimensions */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.85rem" }}>
        <div>
          <label style={labelStyle}>Length (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={length}
              onChange={onLenChange} onBlur={onLenBlur} placeholder="e.g. 15"
              style={{ ...inputStyle, paddingRight: "2.2rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
            />
            <span style={{ position:"absolute", right:"0.7rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
        <div>
          <label style={labelStyle}>Width (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={width}
              onChange={onWidChange} onBlur={onWidBlur} placeholder="e.g. 10"
              style={{ ...inputStyle, paddingRight: "2.2rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
            />
            <span style={{ position:"absolute", right:"0.7rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
      </div>

      {/* Roof type */}
      <div style={{ marginBottom: "0.75rem" }}>
        <label style={labelStyle}>Roof Material</label>
        <select value={initialRoofType} onChange={onRoofChange} style={selectStyle}
          onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
          onBlur={e => { e.target.style.borderColor = C.concreteGrey; }}>
          {Object.keys(RUNOFF_COEFFICIENTS).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      {/* Strip */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", background:C.panelGrey, borderRadius:"7px", padding:"0.5rem 0.75rem", fontSize:"0.72rem", gap:"0.5rem", flexWrap:"wrap" }}>
        <span style={{ color:C.structGrey }}>Area: <strong style={{ color:C.hydroBlue }}>{area.toFixed(1)} m²</strong></span>
        <span style={{ color:C.structGrey }}>Efficiency: <strong style={{ color:C.rechargeGreen }}>{coeff >= 0.8 ? "Excellent" : coeff >= 0.5 ? "Good" : "Low"}</strong></span>
      </div>
    </div>
  );
});

// ─── SMALL DISPLAY ATOMS — no inputs, safe to define anywhere ─────────────────
function SecTitle({ children, color = C.aquiferTeal, icon }) {
  return (
    <div style={{ fontSize:"0.65rem", color, letterSpacing:"0.1em", textTransform:"uppercase", fontWeight:700, marginBottom:"1rem", display:"flex", alignItems:"center", gap:"0.5rem" }}>
      {icon && <span style={{ fontSize:"1rem" }}>{icon}</span>}
      <div style={{ width:"14px", height:"2.5px", background:color, borderRadius:"1px", flexShrink:0 }} />
      {children}
    </div>
  );
}

function MetricCard({ label, value, unit, color, sub, badge, icon }) {
  return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1rem 1.1rem", borderTop:`3px solid ${color}`, boxShadow:"0 2px 8px rgba(15,76,129,0.06)", position:"relative" }}>
      {badge && <div style={{ position:"absolute", top:"0.6rem", right:"0.7rem", fontSize:"0.55rem", color, background:`${color}18`, border:`1px solid ${color}30`, borderRadius:"4px", padding:"0.12rem 0.4rem", fontWeight:700, letterSpacing:"0.05em" }}>{badge}</div>}
      <div style={{ display:"flex", alignItems:"center", gap:"0.35rem", marginBottom:"0.5rem" }}>
        {icon && <span style={{ fontSize:"1rem" }}>{icon}</span>}
        <div style={{ fontSize:"0.63rem", color:C.structGrey, letterSpacing:"0.07em", textTransform:"uppercase", lineHeight:1.3 }}>{label}</div>
      </div>
      <div style={{ fontSize:"1.7rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color, lineHeight:1 }}>{value}</div>
      {unit && <div style={{ fontSize:"0.7rem", color:C.structGrey, marginTop:"0.15rem" }}>{unit}</div>}
      {sub && <div style={{ fontSize:"0.63rem", color:"#94a3b8", marginTop:"0.25rem", lineHeight:1.4 }}>{sub}</div>}
    </div>
  );
}

function InfoChip({ label, value, color }) {
  return (
    <div style={{ background:`${color}10`, border:`1px solid ${color}30`, borderRadius:"7px", padding:"0.5rem 0.7rem" }}>
      <div style={{ fontSize:"0.58rem", color:C.structGrey, letterSpacing:"0.07em", textTransform:"uppercase", marginBottom:"0.12rem" }}>{label}</div>
      <div style={{ fontSize:"0.85rem", fontWeight:700, color }}>{value}</div>
    </div>
  );
}

function DesignRow({ label, value, note }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", padding:"0.5rem 0.75rem", borderBottom:`1px solid ${C.lightBorder}`, gap:"0.5rem" }}>
      <div>
        <div style={{ fontSize:"0.72rem", color:C.structGrey }}>{label}</div>
        {note && <div style={{ fontSize:"0.62rem", color:"#94a3b8", marginTop:"0.06rem" }}>{note}</div>}
      </div>
      <div style={{ fontSize:"0.78rem", fontWeight:700, color:C.hydroBlue, textAlign:"right", flexShrink:0, fontFamily:"'IBM Plex Mono', monospace" }}>{value}</div>
    </div>
  );
}

function ScoreMeter({ score }) {
  const color = score >= 70 ? C.rechargeGreen : score >= 40 ? C.soilAmber : C.overflowRed;
  const label = score >= 70 ? "Excellent" : score >= 40 ? "Moderate" : "Poor";
  const r = 30, circ = 2 * Math.PI * r;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"1.2rem" }}>
      <svg width="72" height="72" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r={r} fill="none" stroke={C.lightBorder} strokeWidth="6" />
        <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - score / 100)}
          strokeLinecap="round" transform="rotate(-90 36 36)" />
        <text x="36" y="42" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="700" fontSize="16" fill={color}>{score}</text>
      </svg>
      <div>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase" }}>Recharge Suitability · CGWB</div>
        <div style={{ fontSize:"1.3rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color }}>{label}</div>
        <div style={{ fontSize:"0.65rem", color:"#94a3b8" }}>Score: {score} / 100</div>
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"8px", padding:"0.7rem 1rem", boxShadow:"0 4px 16px rgba(15,76,129,0.12)" }}>
      <div style={{ fontSize:"0.7rem", color:C.structGrey, marginBottom:"0.3rem", fontWeight:600 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ fontSize:"0.78rem", color:p.color, display:"flex", justifyContent:"space-between", gap:"1.2rem" }}>
          <span>{p.name}</span><strong>{p.value} m³</strong>
        </div>
      ))}
    </div>
  );
}

function StepBar({ step, steps, onStep }) {
  return (
    <div style={{ display:"flex", background:C.pureWhite, borderBottom:`1px solid ${C.lightBorder}`, overflowX:"auto", WebkitOverflowScrolling:"touch" }}>
      {steps.map((s, i) => {
        const active = step === i + 1, done = step > i + 1;
        return (
          <button key={s} onClick={() => onStep(i + 1)} style={{
            flex:"1 1 0", minWidth:"60px", padding:"0.7rem 0.3rem", background:"none", border:"none",
            borderBottom: active ? `3px solid ${C.hydroBlue}` : done ? `3px solid ${C.aquiferTeal}` : "3px solid transparent",
            cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:"0.2rem",
          }}>
            <div style={{ width:"22px", height:"22px", borderRadius:"50%", background: active ? C.hydroBlue : done ? C.aquiferTeal : C.concreteGrey, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"0.65rem", fontWeight:700, color: active||done ? "#fff" : C.structGrey, flexShrink:0 }}>
              {done ? "✓" : i + 1}
            </div>
            <div style={{ fontSize:"0.58rem", color: active ? C.hydroBlue : done ? C.aquiferTeal : C.structGrey, textTransform:"uppercase", fontWeight: active ? 700 : 400, whiteSpace:"nowrap", letterSpacing:"0.04em", overflow:"hidden", maxWidth:"100%", textOverflow:"ellipsis" }}>{s}</div>
          </button>
        );
      })}
    </div>
  );
}

// ─── STEP PANELS — defined at module level, receive all needed props ───────────

function Step1Panel({ district, setDistrict, rainfall, setRainfall, slope, setSlope,
  firstFlushPct, setFirstFlushPct, dryMonths, setDryMonths, customGW, setCustomGW,
  gwInfo, rechargeColor, annualRunoff, onLocationConfirm, isMobile }) {

  // Stable commit handlers
  const onRainfall   = useCallback((v) => setRainfall(v),   [setRainfall]);
  const onSlope      = useCallback((v) => setSlope(v),      [setSlope]);
  const onFF         = useCallback((v) => setFirstFlushPct(v), [setFirstFlushPct]);
  const onDryMonths  = useCallback((v) => setDryMonths(v),  [setDryMonths]);
  const onCustomGW   = useCallback((v) => setCustomGW(v),   [setCustomGW]);

  return (
    <div>
      <SecTitle icon="📍">Where is your building?</SecTitle>

      <LocationPicker onLocationConfirm={onLocationConfirm} isMobile={isMobile} />

      <div style={{ fontSize: "0.68rem", color: C.structGrey, marginBottom: "1rem", textAlign: "center" }}>
        — or enter details manually —
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>District</label>
        <StableSelect value={district} onChange={setDistrict} options={Object.keys(GW_ZONES)} />
        <div style={noteStyle}>Groundwater data auto-loaded for your district</div>
      </div>

      {district === "Custom" ? (
        <div style={fieldWrap}>
          <label style={labelStyle}>Groundwater Level</label>
          <StableInput key="customGW" initialValue={customGW} onCommit={onCustomGW} suffix="m" placeholder="e.g. 12" />
          <div style={noteStyle}>How far below the surface is water? (in metres)</div>
        </div>
      ) : (
        <div style={{ background:`${C.hydroBlue}07`, border:`1px solid ${C.hydroBlue}18`, borderRadius:"9px", padding:"0.9rem 1rem", marginBottom:"1.15rem" }}>
          <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.55rem", fontWeight:700 }}>📍 Auto-detected for {district}</div>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:"0.45rem" }}>
            <InfoChip label="Water Table"    value={`${gwInfo.depth}m`}  color={C.hydroBlue} />
            <InfoChip label="Rock Type"  value={gwInfo.aquifer}       color={C.aquiferTeal} />
            <InfoChip label="Recharge" value={gwInfo.recharge}      color={rechargeColor} />
          </div>
        </div>
      )}

      <div style={fieldWrap}>
        <label style={labelStyle}>Average Rainfall</label>
        <StableInput key="rainfall" initialValue={rainfall} onCommit={onRainfall} suffix="mm/yr" placeholder="e.g. 870" />
        <div style={noteStyle}>mm per year — auto-detected if you used location above</div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Land Slope</label>
        <StableInput key="slope" initialValue={slope} onCommit={onSlope} suffix="%" placeholder="e.g. 2" />
        <div style={noteStyle}>Flat = 0-2% · Gentle slope = 2-5% · Steep = 10%+</div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>First Rain Washoff</label>
        <StableInput key="firstFlush" initialValue={firstFlushPct} onCommit={onFF} suffix="%" placeholder="e.g. 10" />
        <div style={noteStyle}>First rain cleans the roof — 10% is recommended</div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Months Without Rain</label>
        <StableInput key="dryMonths" initialValue={dryMonths} onCommit={onDryMonths} suffix="mo" placeholder="e.g. 8" />
        <div style={noteStyle}>Auto-set for your district — used for tank sizing</div>
      </div>

      <div style={{ background:`${C.aquiferTeal}0d`, border:`1px dashed ${C.aquiferTeal}40`, borderRadius:"9px", padding:"0.85rem 1rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.aquiferTeal, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.4rem", fontWeight:700 }}>💧 Live Preview</div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.8rem", marginBottom:"0.2rem" }}>
          <span style={{ color:C.structGrey }}>Rainwater you can collect</span>
          <strong style={{ color:C.hydroBlue }}>{annualRunoff.toFixed(0)} m³/year</strong>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.8rem" }}>
          <span style={{ color:C.structGrey }}>First rain washoff deducted</span>
          <strong style={{ color:C.aquiferTeal }}>{firstFlushPct}% ✓</strong>
        </div>
      </div>
    </div>
  );
}

function Step2Panel({ roofBlocks, addBlock, onUpdate, onRemove, totalArea, weightedC, annualRunoff }) {
  return (
    <div>
      <SecTitle icon="🏠">Tell us about your roof</SecTitle>
      <div style={{ fontSize:"0.72rem", color:C.structGrey, marginBottom:"1rem", lineHeight:1.55, background:C.panelGrey, borderRadius:"7px", padding:"0.65rem 0.85rem" }}>
        Measure the outer edges of each roof section. Even rough estimates work fine — no need to be exact.
      </div>

      {roofBlocks.map((b, i) => (
        <RoofBlockRow
          key={b.id}
          blockId={b.id}
          index={i}
          initialLength={b.length}
          initialWidth={b.width}
          initialRoofType={b.roofType}
          onUpdate={onUpdate}
          onRemove={onRemove}
          canRemove={roofBlocks.length > 1}
        />
      ))}

      {roofBlocks.length < 6 && (
        <button onClick={addBlock} style={{ width:"100%", padding:"0.65rem", background:`${C.aquiferTeal}10`, border:`1.5px dashed ${C.aquiferTeal}55`, borderRadius:"9px", color:C.aquiferTeal, fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.8rem", cursor:"pointer", fontWeight:600, marginBottom:"0.9rem" }}>
          + Add Another Roof Section ({roofBlocks.length}/6)
        </button>
      )}

      <div style={{ background:`${C.hydroBlue}07`, border:`1px solid ${C.hydroBlue}18`, borderRadius:"9px", padding:"0.85rem 1rem" }}>
        {[["Total Roof Area", `${totalArea.toFixed(1)} m²`, C.hydroBlue], ["Roof Efficiency", `${(weightedC * 100).toFixed(0)}%`, C.rechargeGreen], ["Rainwater Collected", `${annualRunoff.toFixed(1)} m³/year`, C.monsoonBlue]].map(([k, v, col]) => (
          <div key={k} style={{ display:"flex", justifyContent:"space-between", fontSize:"0.8rem", marginBottom:"0.25rem" }}>
            <span style={{ color:C.structGrey }}>{k}</span>
            <strong style={{ color:col }}>{v}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function Step3Panel({ buildingType, setBuildingType, population, setPopulation, customLPCD, setCustomLPCD,
  _lpcd, _nonPotablePct, dailyDemand, annualDemand, supplyRatio }) {
  const onPop = useCallback((v) => setPopulation(v), [setPopulation]);
  const onLPCD = useCallback((v) => setCustomLPCD(v), [setCustomLPCD]);
  return (
    <div>
      <SecTitle icon="👥">How many people use water here?</SecTitle>

      <div style={fieldWrap}>
        <label style={labelStyle}>Building Type</label>
        <StableSelect value={buildingType} onChange={setBuildingType} options={Object.keys(BUILDING_TYPES)} />
        <div style={noteStyle}>Sets default water usage per person</div>
      </div>

      <div style={{ background:`${C.monsoonBlue}08`, border:`1px solid ${C.monsoonBlue}20`, borderRadius:"9px", padding:"0.85rem 1rem", marginBottom:"1.15rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.45rem", fontWeight:700 }}>📊 Default for {buildingType}</div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.2rem" }}>
          <span style={{ color:C.structGrey }}>Water per person</span>
          <strong style={{ color:C.monsoonBlue }}>{BUILDING_TYPES[buildingType].lpcd} litres/day</strong>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem" }}>
          <span style={{ color:C.structGrey }}>Non-drinking use</span>
          <strong style={{ color:C.wseViolet }}>{(BUILDING_TYPES[buildingType].nonPotablePct * 100).toFixed(0)}%</strong>
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Number of People</label>
        <StableInput key="population" initialValue={population} onCommit={onPop} suffix="people" placeholder="e.g. 6" />
        <div style={noteStyle}>How many people use water here daily?</div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Custom Water Usage (optional)</label>
        <StableInput key="customLPCD" initialValue={customLPCD} onCommit={onLPCD} suffix="L/day" placeholder={`Default: ${BUILDING_TYPES[buildingType].lpcd}`} />
        <div style={noteStyle}>Leave blank to use the default for {buildingType}</div>
      </div>

      <div style={{ background:`${C.aquiferTeal}0d`, border:`1px dashed ${C.aquiferTeal}40`, borderRadius:"9px", padding:"0.85rem 1rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.aquiferTeal, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.4rem", fontWeight:700 }}>💧 Water Needs Summary</div>
        {[
          ["Daily Water Need",      `${(dailyDemand * 1000).toFixed(0)} litres/day`, C.soilAmber],
          ["Annual Water Need",     `${annualDemand.toFixed(0)} m³/year`,          C.soilAmber],
          ["Rain Coverage", supplyRatio >= 1 ? "Rain can cover all your needs ✓" : `Rain covers ${(supplyRatio * 100).toFixed(0)}% of your needs`, supplyRatio >= 1 ? C.rechargeGreen : C.overflowRed],
        ].map(([k, v, col]) => (
          <div key={k} style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.2rem" }}>
            <span style={{ color:C.structGrey }}>{k}</span>
            <strong style={{ color:col }}>{v}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function Step4Panel({ soilType, setSoilType, rScore, rRec }) {
  return (
    <div>
      <SecTitle icon="🌱">Your soil & groundwater</SecTitle>

      <div style={fieldWrap}>
        <label style={labelStyle}>Soil Type</label>
        <StableSelect value={soilType} onChange={setSoilType} options={Object.keys(SOIL_DATA)} />
        <div style={noteStyle}>Not sure? "Loam" is a safe default for most areas</div>
      </div>

      <div style={{ background:`${SOIL_DATA[soilType].color}12`, border:`1px solid ${SOIL_DATA[soilType].color}35`, borderRadius:"9px", padding:"0.85rem 1rem", marginBottom:"1.15rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.4rem" }}>How Fast Water Soaks In</div>
        <div style={{ display:"flex", alignItems:"center", gap:"0.55rem" }}>
          <div style={{ width:"10px", height:"10px", borderRadius:"50%", background:SOIL_DATA[soilType].color, flexShrink:0 }} />
          <span style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.05rem", color:SOIL_DATA[soilType].color }}>{SOIL_DATA[soilType].label}</span>
          <span style={{ color:C.structGrey, fontSize:"0.73rem", marginLeft:"auto" }}>
            {SOIL_DATA[soilType].k < 0.5 ? "Water drains slowly" : SOIL_DATA[soilType].k < 5 ? "Water drains at medium speed" : "Water drains quickly"}
          </span>
        </div>
      </div>

      <div style={{ background:C.panelGrey, border:`1px solid ${C.lightBorder}`, borderRadius:"9px", padding:"0.85rem 1rem", marginBottom:"1.15rem" }}>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.5rem", fontWeight:700 }}>🌍 Groundwater Recharge</div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.25rem" }}>
          <span style={{ color:C.structGrey }}>Recharge Score</span>
          <strong style={{ color: rScore >= 70 ? C.rechargeGreen : rScore >= 40 ? C.soilAmber : C.overflowRed }}>{rScore}/100 — {rScore >= 70 ? "Excellent" : rScore >= 40 ? "Good" : "Low"}</strong>
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:"0.35rem" }}>
          <span style={{ color:C.structGrey }}>Recommended System</span>
          <strong style={{ color:C.hydroBlue }}>{rRec.type}</strong>
        </div>
        <div style={{ fontSize:"0.7rem", color:C.structGrey, lineHeight:1.55 }}>{rRec.reason}</div>
      </div>
    </div>
  );
}

// ─── ML ANALYSIS COMPONENTS (Objective 5) ────────────────────────────────────
function ShapBar({ entry, maxAbs }) {
  const pos = entry.shap_value >= 0;
  const norm = Math.min(Math.abs(entry.shap_value) / maxAbs, 1);
  const width = Math.max(norm * 100, 1.5);
  const color = pos ? C.rechargeGreen : C.overflowRed;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"0.45rem", marginBottom:"0.32rem" }}>
      <div style={{ width:"37%", textAlign:"right", fontSize:"0.62rem", color:C.structGrey, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }} title={entry.feature}>{entry.feature}</div>
      <div style={{ flex:1, background:C.panelGrey, borderRadius:"3px", height:"13px", position:"relative" }}>
        <div style={{
          width:`${width}%`, height:"100%", borderRadius:"3px", background:color, opacity:0.85,
          float: pos ? "left" : "right",
        }} />
      </div>
      <div style={{ width:"21%", fontSize:"0.6rem", fontFamily:"'IBM Plex Mono', monospace", color:pos?C.rechargeGreen:C.overflowRed, textAlign:"left", whiteSpace:"nowrap" }}>
        {pos ? "+" : ""}{entry.shap_value.toFixed(2)}
      </div>
    </div>
  );
}

function StructureProbaBar({ label, prob, color, highlight }) {
  return (
    <div style={{ marginBottom:"0.45rem" }}>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.62rem", marginBottom:"0.18rem" }}>
        <span style={{ color: highlight ? color : C.structGrey, fontWeight: highlight ? 700 : 400 }}>{label}</span>
        <span style={{ color: highlight ? color : C.structGrey, fontWeight: highlight ? 700 : 400, fontFamily:"'IBM Plex Mono', monospace" }}>{(prob*100).toFixed(1)}%</span>
      </div>
      <div style={{ background:C.panelGrey, borderRadius:"4px", height:"8px", overflow:"hidden" }}>
        <div style={{ width:`${(prob*100).toFixed(1)}%`, height:"100%", background:color, borderRadius:"4px", opacity: highlight ? 1 : 0.35 }} />
      </div>
    </div>
  );
}

function MlPanel({ ml, loading, error, isMobile }) {
  const card = (bg, border, title, body) => (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
      {title}
      {body}
    </div>
  );

  if (loading && !ml) return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.5rem", textAlign:"center" }}>
      <div style={{ fontSize:"0.78rem", color:C.structGrey, marginBottom:"0.5rem" }}>Running Random Forest model with SHAP explanations…</div>
      <div style={{ color:C.hydroBlue, fontSize:"1.2rem", animation:"spin 0.9s linear infinite" }}>◌</div>
    </div>
  );

  if (error && !ml) return (
    <div style={{ background:`${C.soilAmber}0a`, border:`1px dashed ${C.soilAmber}50`, borderRadius:"10px", padding:"1.5rem", textAlign:"center" }}>
      <div style={{ fontSize:"0.95rem", fontWeight:700, color:C.soilAmber, marginBottom:"0.4rem" }}>⚠ ML Server Not Reachable</div>
      <div style={{ fontSize:"0.7rem", color:C.structGrey, lineHeight:1.7, marginBottom:"0.6rem" }}>
        JalSetu ML needs the FastAPI backend running. From the project root:<br />
        <code style={{ background:C.panelGrey, padding:"0.1rem 0.4rem", borderRadius:"4px", fontSize:"0.68rem" }}>uvicorn ml.app:app --port 8000</code>
      </div>
      <div style={{ fontSize:"0.62rem", color:"#94a3b8" }}>{error}</div>
    </div>
  );

  if (!ml) return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.5rem", textAlign:"center", color:C.structGrey, fontSize:"0.75rem" }}>
      Complete all 4 steps above to see the Random Forest + SHAP prediction.
    </div>
  );

  const { ml_prediction, structure, physics, explanation } = ml;
  const maxAbs = Math.max(...explanation.volume_waterfall.map(e => Math.abs(e.shap_value)), 1e-6);
  const structColors = { percolation_pit: C.aquiferTeal, storage_tank: C.monsoonBlue, recharge_trench: C.soilAmber };
  const structDescriptions = {
    percolation_pit: "Pit excavated to permeable zone — good where soil k ≥ 0.5 mm/hr and GW ≥ 5 m",
    storage_tank:    "Above/underground storage tank — best where infiltration is slow (k < 0.5) or GW shallow",
    recharge_trench: "Long narrow trench along contours — suits steep slopes (>10%) for detention + slow percolation",
  };

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"0.85rem" }}>
      {/* ── Volume prediction cards ── */}
      <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(3,1fr)", gap:"0.75rem" }}>
        <MetricCard label="ML Predicted Harvest" icon="🤖" value={ml_prediction.harvest_volume_m3.toFixed(1)} unit="m³ / year" color={C.wseViolet} badge="RF"
          sub="RandomForestRegressor.predict() — learns residuals physics can't see" />
        <MetricCard label="Physics Prediction" icon="📐" value={physics.harvest_volume_m3.toFixed(1)} unit="m³ / year" color={C.hydroBlue} badge="IS:15797"
          sub="V = R×A×C×(1−FF)/1000 — the tool's built-in calc" />
        <MetricCard label="ML − Physics" icon="⚖️" value={`${physics.delta_pct > 0 ? "+" : ""}${physics.delta_pct.toFixed(1)}%`} unit={`${physics.delta_ml_vs_physics_m3 > 0 ? "+" : ""}${physics.delta_ml_vs_physics_m3.toFixed(1)} m³`} color={Math.abs(physics.delta_pct) > 10 ? C.soilAmber : C.rechargeGreen} badge="residual"
          sub={Math.abs(physics.delta_pct) > 10
            ? "Large gap — ML corrects systematic loss (soil, roof age, overflow, region)"
            : "Small gap — ML and physics agree closely"} />
      </div>

      {/* ── Structure recommendation ── */}
      {card(
        C.pureWhite, C.lightBorder,
        <SecTitle color={C.aquiferTeal} icon="🌊">Recommended Structure — RandomForestClassifier</SecTitle>,
        <>
          <div style={{ display:"flex", alignItems:"center", gap:"0.8rem", marginBottom:"0.9rem" }}>
            <div style={{ flex:"0 0 auto", fontSize:"1.15rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, color:structColors[structure.label] || C.hydroBlue, padding:"0.5rem 1rem", background:`${structColors[structure.label] || C.hydroBlue}12`, border:`1px solid ${structColors[structure.label] || C.hydroBlue}40`, borderRadius:"9px" }}>
              {structure.label.replace(/_/g, " ")}
            </div>
            <div style={{ fontSize:"0.68rem", color:C.structGrey, lineHeight:1.5, flex:1 }}>
              {structDescriptions[structure.label]}
            </div>
          </div>
          {Object.entries(structure.probabilities).map(([label, prob]) => (
            <StructureProbaBar key={label} label={`${label.replace(/_/g, " ")}`} prob={prob} color={structColors[label] || C.structGrey} highlight={label === structure.label} />
          ))}
          <div style={{ fontSize:"0.62rem", color:"#94a3b8", marginTop:"0.5rem" }}>
            Confidence: {(structure.confidence*100).toFixed(0)}% · test-set Accuracy 94.9%, F1-macro 0.756.
            Class imbalance makes recharge_trench rare (2.3% of data) — treat as advisory when recommended.
          </div>
        </>
      )}

      {/* ── SHAP waterfall ── */}
      {card(
        C.pureWhite, C.lightBorder,
        <SecTitle color={C.wseViolet} icon="🔍">Why this prediction? — SHAP Local Explanation</SecTitle>,
        <>
          <div style={{ fontSize:"0.62rem", color:C.structGrey, marginBottom:"0.6rem", lineHeight:1.6 }}>
            TreeExplainer attribution for the ML harvest prediction. Green bars push the prediction up, red push it down.
            <code style={{ background:C.panelGrey, padding:"0.05rem 0.35rem", borderRadius:"4px", fontSize:"0.6rem" }}>positive → more harvest</code>
          </div>
          <div style={{ marginBottom:"0.4rem" }}>
            {explanation.volume_waterfall.map((e, i) => (
              <ShapBar key={i} entry={e} maxAbs={maxAbs} />
            ))}
          </div>
          <div style={{ fontSize:"0.62rem", color:"#94a3b8" }}>
            Feature values shown are raw inputs; Green=↑ prediction, Red=↓. Global importance: total_area_m2 › rainfall_mm › runoff_coeff_C › roof_age_yr › seasonality_index.
          </div>
        </>
      )}

      {/* ── Model metadata ── */}
      {card(
        C.panelGrey, C.lightBorder,
        <SecTitle color={C.structGrey} icon="📚">Model Card — Explainable ML Layer</SecTitle>,
        <div style={{ fontSize:"0.65rem", color:C.structGrey, lineHeight:1.8 }}>
          Volume regressor: RandomForest (300 trees, min_samples_leaf=5) — test R² 0.987, MAE 4.4 m³ — beats fixed-C physics
          (R² 0.874, MAE 17.2 m³) by <strong style={{ color:C.rechargeGreen }}>74%</strong> on MAE. Trained on 6,528 building×station-year
          rows across 49 pan-India stations (2005–2021 real rainfall from Open-Meteo, IS:15797/CGWB coefficients).
          SHAP uses TreeSHAP — exact, game-theoretic feature attribution. Generated by Objectives 1–4 pipeline.
        </div>
      )}
    </div>
  );
}

// ─── RESULTS PANEL — also defined at module level ─────────────────────────────
function ResultsPanel({ isMobile, derived }) {
  const [activeTab, setActiveTab] = useState("overview");
  const { annualRunoff, annualDemand, dailyDemand, lpcd, firstFlushPct, wse, reliability,
    nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
    roofBlocks, weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
    rScore, rRec, priorityColor, supplyRatio, dryMos, district, rainNum, slopeNum,
    soilType, popNum, buildingType,
    mlResult, mlLoading, mlError } = derived;

  const tabs = [
    { id:"overview",    label:"Your Results" },
    { id:"charts",      label:"Monthly Details" },
    { id:"design",      label:"System Design" },
    { id:"recharge",    label:"Groundwater" },
    { id:"ml",          label:"ML Analysis" },
    { id:"summary",     label:"Report" },
    { id:"references",  label:"Sources" },
  ];

  return (
    <div style={{ padding: isMobile ? "1rem" : "1.5rem", background:C.mistWhite }}>
      {/* Tab bar */}
      <div style={{ display:"flex", background:C.pureWhite, borderRadius:"10px", border:`1px solid ${C.lightBorder}`, padding:"3px", marginBottom:"1.1rem", gap:"2px", overflowX:"auto", WebkitOverflowScrolling:"touch", scrollbarWidth:"none" }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
            flex:"1 1 auto", minWidth: isMobile ? "72px" : "auto", padding: isMobile ? "0.4rem 0.45rem" : "0.45rem 0.6rem", border:"none", borderRadius:"7px",
            background: activeTab === t.id ? C.hydroBlue : "none",
            color: activeTab === t.id ? "#fff" : C.structGrey,
            fontFamily:"'IBM Plex Mono', monospace", fontSize: isMobile ? "0.62rem" : "0.7rem",
            fontWeight: activeTab === t.id ? 700 : 400,
            cursor:"pointer", whiteSpace:"nowrap", transition:"all 0.15s",
          }}>{t.label}</button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === "overview" && (
        <>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"0.85rem" }}>
            <MetricCard label="Rainwater Collected"    icon="💧" value={annualRunoff.toFixed(0)} unit="m³ / year" color={C.hydroBlue}   sub={`${(annualRunoff*1000).toFixed(0)} litres from your roof`} />
            <MetricCard label="Water You Need"    icon="🏠" value={annualDemand.toFixed(0)}  unit="m³ / year" color={C.soilAmber}   sub={`${(dailyDemand*1000).toFixed(0)} litres/day for ${Math.round(popNum)} people`} />
            <MetricCard label="Water Savings"              icon="📊" value={`${wse}%`}                unit="of your water need covered by rain" color={wse>=60?C.rechargeGreen:wse>=35?C.soilAmber:C.overflowRed} sub={`${reliability}% of days fully covered`} />
            <MetricCard label="Non-Drinking Water" icon="🚿" value={`${nonPotableWse}%`}    unit="toilets & washing covered" color={C.wseViolet} sub={`${(nonPotablePct*100).toFixed(0)}% of demand is non-drinking`} />
          </div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"1rem" }}>
            <MetricCard label="Tank Size" icon="🛢️" value={`${tankSize} m³`}        unit={`${(tankSize*1000).toFixed(0)} litres capacity`} color={C.monsoonBlue} sub={`Ratio method: ${tankSizeRatio}m³ · Dry period: ${tankSizeDryPd}m³`} />
            <MetricCard label="Roof Area"   icon="📐" value={`${totalArea.toFixed(0)} m²`} unit={`${roofBlocks.length} section(s)`} color={C.aquiferTeal} sub={`Efficiency: ${(weightedC*100).toFixed(0)}%`} />
            <MetricCard label="Drainpipe"     icon="🔧" value={`${dp.pipeDia}mm`}        unit="recommended pipe size" color={C.structGrey} sub={`Max flow: ${(dp.peakFlow*1000).toFixed(2)} litres/sec`} />
            <MetricCard label="Water Table"         icon="🌍" value={`${gwDepth}m`}            unit="below ground" color={rechargeColor} sub={`${gwInfo.aquifer} rock · ${gwInfo.recharge} recharge`} />
          </div>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle color={C.hydroBlue} icon="🛢️">Tank Sizing — Dual Method Comparison</SecTitle>
            <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:"0.75rem" }}>
              {[
                { label:"Ratio Method",        value:`${tankSizeRatio} m³`, sub:`Supply ratio: ${supplyRatio.toFixed(2)}`, color:C.monsoonBlue },
                { label:"Dry-Period Method",   value:`${tankSizeDryPd} m³`, sub:`${dryMos} dry months · V=t·n·q·0.4`,     color:C.aquiferTeal },
                { label:"✓ Recommended (Max)", value:`${tankSize} m³`,      sub:"Conservative — takes larger of both",                   color:C.rechargeGreen, h:true },
              ].map(({ label, value, sub, color, h }) => (
                <div key={label} style={{ background:`${color}08`, border:`${h?2:1}px solid ${color}${h?"50":"20"}`, borderRadius:"9px", padding:"0.9rem" }}>
                  <div style={{ fontSize:"0.63rem", color:h?color:C.structGrey, textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:"0.3rem", fontWeight:h?700:400 }}>{label}</div>
                  <div style={{ fontSize:"1.6rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color }}>{value}</div>
                  <div style={{ fontSize:"0.65rem", color:C.structGrey, marginTop:"0.2rem" }}>{sub}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Charts */}
      {activeTab === "charts" && (
        <>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:"0.85rem", marginBottom:"0.85rem" }}>
            <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
              <SecTitle>Monthly Runoff — After First-Flush (m³)</SecTitle>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={monthlyRunoff} margin={{ top:4, right:4, bottom:0, left:-14 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} vertical={false} />
                  <XAxis dataKey="month" tick={{ fill:C.structGrey, fontSize:10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill:C.structGrey, fontSize:9 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="runoff" name="Runoff" fill={C.rainfallBlue} radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
              <SecTitle>Water Balance — WSE Model (m³)</SecTitle>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={waterBalance} margin={{ top:4, right:4, bottom:0, left:-14 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} />
                  <XAxis dataKey="month" tick={{ fill:C.structGrey, fontSize:10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill:C.structGrey, fontSize:9 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <ReferenceLine y={0} stroke={C.lightBorder} />
                  <Line type="monotone" dataKey="inflow"  name="Inflow"  stroke={C.rainfallBlue}  strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="demand"  name="Demand"  stroke={C.soilAmber}     strokeWidth={2} dot={false} strokeDasharray="5 3" />
                  <Line type="monotone" dataKey="storage" name="Storage" stroke={C.rechargeGreen} strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="deficit" name="Deficit" stroke={C.overflowRed}   strokeWidth={1.5} dot={false} strokeDasharray="3 2" />
                </LineChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", gap:"1rem", marginTop:"0.5rem", paddingTop:"0.5rem", borderTop:`1px solid ${C.lightBorder}`, flexWrap:"wrap" }}>
                {[["Inflow",C.rainfallBlue],["Demand",C.soilAmber],["Storage",C.rechargeGreen],["Deficit",C.overflowRed]].map(([l,col]) => (
                  <div key={l} style={{ display:"flex", alignItems:"center", gap:"0.35rem", fontSize:"0.65rem", color:C.structGrey }}>
                    <div style={{ width:"14px", height:"2.5px", background:col, borderRadius:"1px" }} />{l}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <div style={{ padding:"0.85rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}` }}>
              <SecTitle color={C.hydroBlue}>Monthly Water Balance Table</SecTitle>
            </div>
            <div style={{ overflowX:"auto" }}>
              <table style={{ width:"100%", borderCollapse:"collapse", fontSize:"0.72rem", fontFamily:"'IBM Plex Mono', monospace" }}>
                <thead>
                  <tr style={{ background:C.panelGrey }}>
                    {["Month","Inflow m³","Demand m³","Storage m³","Deficit m³","Met m³"].map(h => (
                      <th key={h} style={{ padding:"0.55rem 0.85rem", textAlign:"right", color:C.structGrey, fontSize:"0.65rem", fontWeight:600, letterSpacing:"0.05em", whiteSpace:"nowrap", textTransform:"uppercase" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {waterBalance.map((row, i) => (
                    <tr key={row.month} style={{ background: i%2===0 ? C.pureWhite : C.panelGrey }}>
                      <td style={{ padding:"0.45rem 0.85rem", color:C.graphite, fontWeight:600 }}>{row.month}</td>
                      <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.rainfallBlue }}>{row.inflow}</td>
                      <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.soilAmber }}>{row.demand}</td>
                      <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.rechargeGreen }}>{row.storage}</td>
                      <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color: row.deficit>0 ? C.overflowRed : C.structGrey }}>{row.deficit}</td>
                      <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.hydroBlue }}>{row.met}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Design */}
      {activeTab === "design" && (
        <>
          <SecTitle color={C.hydroBlue} icon="📐">Site-Specific Design Parameters · IS:15797:2008</SecTitle>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:"0.85rem", marginBottom:"0.85rem" }}>
            {[
              { title:"RCC Underground Tank", sub:"Storage Tank", bg:C.hydroBlue, rows:[
                ["Capacity", `${tankSize} m³ (${(tankSize*1000).toFixed(0)} L)`],
                ["L × B × D", `${dp.tankL}m × ${dp.tankB}m × ${dp.tankD}m`, "L:B:D = 2:1:1.5 ratio"],
                ["First-Flush Vol", `${dp.firstFlushVol} L`, "Roof area ÷ 40 · IS:15797"],
                ["First-Flush Pipe", `${dp.pipeDia}mm PVC`],
                ["Tank Material", "RCC / Ferro-cement", "IS:3370 compliance"],
              ]},
              { title:"Dual-Media Filter", sub:"Filtration System", bg:C.aquiferTeal, rows:[
                ["Filter Bed Area", `${dp.filterArea} m²`, "Roof area ÷ 50"],
                ["Filter Diameter", `${dp.filterDia}m`, "Circular bed"],
                ["Gravel Layer", "300mm", "20–40mm graded gravel"],
                ["Sand Layer", "300mm", "Fine sand 0.6–2mm"],
                ["Total Depth", "600mm", "IS:15797 Clause 5.4"],
              ]},
              { title:"Gutters & Downpipes", sub:"Conveyance System", bg:C.monsoonBlue, rows:[
                ["Design Intensity", "25 mm/hr", "Marathwada design storm"],
                ["Peak Runoff", `${(dp.peakFlow*1000).toFixed(2)} L/s`, "Q = C·I·A / 36"],
                ["Pipe Diameter", `${dp.pipeDia}mm PVC`, "Manning n = 0.01"],
                ["Flow Velocity", `${dp.velocity} m/s`, "Half-full design"],
                ["Gutter Slope", "1:200 min", "IS:1742 recommendation"],
              ]},
            ].map(({ title, sub, bg, rows }) => (
              <div key={title} style={{ border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
                <div style={{ background:bg, padding:"0.65rem 0.9rem" }}>
                  <div style={{ fontSize:"0.6rem", color:"rgba(255,255,255,0.65)", letterSpacing:"0.1em", textTransform:"uppercase" }}>{sub}</div>
                  <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.05rem", color:"#fff" }}>{title}</div>
                </div>
                <div style={{ background:C.panelGrey }}>
                  {rows.map(([l, v, n]) => <DesignRow key={l} label={l} value={v} note={n} />)}
                </div>
              </div>
            ))}
          </div>
          <div style={{ background:`${C.hydroBlue}07`, border:`1px dashed ${C.hydroBlue}28`, borderRadius:"9px", padding:"0.9rem 1.1rem" }}>
            <SecTitle color={C.aquiferTeal}>Engine Equations</SecTitle>
            <div style={{ display:"grid", gridTemplateColumns: isMobile?"1fr":"1fr 1fr", gap:"0.4rem 2rem", fontSize:"0.73rem", color:C.graphite, lineHeight:2, fontFamily:"'IBM Plex Mono', monospace" }}>
              {["Q = P × A × C × (1−FF) / 1000","S_t = min(max(S_(t-1)+Q_t−D_t,0),Cap)","WSE = Σmet / Σdemand × 100","V_dry = t × n × q × 0.4","Q_peak = C × I × A / 36","Manning: V = (1/n) × R^(2/3) × S^(1/2)"].map(eq => <div key={eq}>{eq}</div>)}
            </div>
          </div>
        </>
      )}

      {/* Recharge */}
      {activeTab === "recharge" && (
        <>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.2rem", marginBottom:"0.85rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle>Recharge System Recommendation · CGWB</SecTitle>
            <div style={{ display:"flex", alignItems:"flex-start", gap:"1.5rem", flexWrap:"wrap" }}>
              <ScoreMeter score={rScore} />
              <div style={{ flex:1, minWidth:"200px", borderLeft:`2px solid ${C.lightBorder}`, paddingLeft:"1.3rem" }}>
                <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.25rem" }}>Recommended Structure</div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.35rem", color:C.hydroBlue, marginBottom:"0.3rem" }}>{rRec.type}</div>
                <div style={{ fontSize:"0.73rem", color:C.structGrey, lineHeight:1.6, marginBottom:"0.3rem" }}>{rRec.reason}</div>
                <div style={{ fontSize:"0.68rem", color:"#94a3b8", fontFamily:"'IBM Plex Mono', monospace", marginBottom:"0.5rem" }}>{rRec.dim}</div>
                <div style={{ display:"inline-flex", alignItems:"center", gap:"0.4rem", padding:"0.25rem 0.65rem", borderRadius:"100px", background:`${priorityColor}12`, border:`1px solid ${priorityColor}28` }}>
                  <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:priorityColor }} />
                  <span style={{ fontSize:"0.62rem", color:priorityColor, fontWeight:700, letterSpacing:"0.07em" }}>{rRec.priority} PRIORITY</span>
                </div>
              </div>
            </div>
          </div>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle>CGWB Recharge Decision Matrix</SecTitle>
            {[["GW Depth < 5m","Recharge Shaft",C.monsoonBlue],["Clay / k < 0.1","Storage Only",C.overflowRed],["Slope > 10%","Recharge Trench",C.soilAmber],["Score ≥ 70","Pit + Storage",C.rechargeGreen],["Score 40–70","Recharge Pit",C.aquiferTeal],["Score < 40","Storage Tank Only",C.structGrey]].map(([cond, res, col]) => (
              <div key={cond} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0.55rem 0", borderBottom:`1px solid ${C.lightBorder}` }}>
                <span style={{ fontSize:"0.73rem", color:C.structGrey }}>{cond}</span>
                <span style={{ fontSize:"0.73rem", color:col, fontWeight:700 }}>→ {res}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ML Analysis */}
      {activeTab === "ml" && (
        <MlPanel ml={mlResult} loading={mlLoading} error={mlError} isMobile={isMobile} />
      )}

      {/* Summary */}
      {activeTab === "summary" && (
        <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
          <div style={{ padding:"0.85rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, background:C.panelGrey }}>
            <SecTitle color={C.hydroBlue}>Your Complete Assessment</SecTitle>
          </div>
          {[
            ["Location",district],["Average Rainfall",`${rainNum} mm/year`],["Land Slope",`${slopeNum}%`],
            ["Total Roof Area",`${totalArea.toFixed(0)} m²`],["Roof Sections",roofBlocks.length],
            ["Roof Efficiency",`${(weightedC*100).toFixed(0)}%`],["First Rain Washoff",`${firstFlushPct}%`],
            ["Rainwater Collected",`${annualRunoff.toFixed(1)} m³/year`],["Building Type",buildingType],
            ["Number of People",popNum],["Water Per Person",`${lpcd} litres/day`],
            ["Daily Water Need",`${(dailyDemand*1000).toFixed(0)} litres/day`],
            ["Annual Water Need",`${annualDemand.toFixed(1)} m³/year`],["Rain Coverage",supplyRatio >= 1 ? "100% (fully covered)" : `${(supplyRatio*100).toFixed(0)}%`],
            ["Tank Size (Ratio)",`${tankSizeRatio} m³`],["Tank Size (Dry Period)",`${tankSizeDryPd} m³`],
            ["Recommended Tank",`${tankSize} m³ (${(tankSize*1000).toFixed(0)} litres)`],["Tank Dimensions",`${dp.tankL}×${dp.tankB}×${dp.tankD}m`],
            ["First Rain Collection",`${dp.firstFlushVol} litres`],["Filter Size",`${dp.filterArea}m² area · ${dp.filterDia}m diameter`],
            ["Drainpipe",`${dp.pipeDia}mm PVC`],["Max Water Flow",`${(dp.peakFlow*1000).toFixed(2)} litres/sec`],
            ["Water Savings",`${wse}%`],["Days Fully Covered",`${reliability}%`],["Non-Drinking Coverage",`${nonPotableWse}%`],
            ["Soil Type",soilType],["Water Table",`${gwDepth}m below ground`],
            ["Recharge Score",`${rScore}/100`],["Recharge System",rRec.type],["Dry Months",`${dryMos} months`],
          ].map(([k,v], i) => (
            <div key={k} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0.5rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, background: i%2===0 ? C.pureWhite : C.panelGrey, gap:"1rem" }}>
              <span style={{ fontSize:"0.73rem", color:C.structGrey, flexShrink:0 }}>{k}</span>
              <span style={{ fontSize:"0.73rem", color:C.graphite, fontWeight:600, textAlign:"right" }}>{v}</span>
            </div>
          ))}
          <div style={{ padding:"0.85rem 1.1rem", background:`${C.hydroBlue}07`, fontSize:"0.68rem", color:C.structGrey, lineHeight:1.7 }}>
            <strong style={{ color:C.hydroBlue }}>Based on Indian Standards: </strong>IS:15797 · IS:1172 · IS:3370 · CGWB &nbsp;·&nbsp; <span style={{ color:C.aquiferTeal, cursor:"pointer" }} onClick={() => setActiveTab("references")}>View sources →</span>
          </div>
        </div>
      )}
      {/* References */}
      {activeTab === "references" && (
        <div style={{ display:"flex", flexDirection:"column", gap:"0.85rem" }}>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <div style={{ background:C.deepBlue, padding:"0.75rem 1.1rem" }}>
              <div style={{ fontSize:"0.58rem", color:"rgba(255,255,255,0.55)", letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:"0.2rem" }}>Indian Standards & Government Guidelines</div>
              <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.1rem", color:"#fff" }}>Standards & Codes</div>
            </div>
            {[
              ["IS:15797:2008", "Rainwater Harvesting — Code of Practice", "Bureau of Indian Standards, New Delhi", "Runoff coefficients, tank sizing, filter design, first-flush calculations"],
              ["IS:1172:1993", "Code of Basic Requirements for Water Supply, Drainage and Sanitation", "Bureau of Indian Standards, New Delhi", "Per-capita water demand (LPCD) for various building types"],
              ["IS:3370:2009", "Code of Practice for Concrete Structures for Storage of Liquids", "Bureau of Indian Standards, New Delhi", "RCC underground tank design and compliance"],
              ["IS:1742:1983", "Code of Practice for Building Drainage", "Bureau of Indian Standards, New Delhi", "Gutter slope, downpipe sizing recommendations"],
              ["CGWB, 2013", "Master Plan for Artificial Recharge to Ground Water in India", "Central Ground Water Board, Ministry of Jal Shakti, GoI", "Recharge structure selection, aquifer suitability, decision matrix"],
              ["GoI RWH Manual", "Rooftop Rainwater Harvesting — A Practical Guide", "Ministry of Jal Shakti, Government of India", "Dry-period tank sizing method (V = t × n × q × 0.4)"],
            ].map(([code, title, org, use]) => (
              <div key={code} style={{ padding:"0.75rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, display:"flex", gap:"1rem", alignItems:"flex-start" }}>
                <div style={{ minWidth:"110px", flexShrink:0 }}>
                  <div style={{ fontSize:"0.68rem", fontWeight:700, color:C.hydroBlue, fontFamily:"'IBM Plex Mono', monospace" }}>{code}</div>
                </div>
                <div>
                  <div style={{ fontSize:"0.78rem", fontWeight:600, color:C.graphite, marginBottom:"0.18rem" }}>{title}</div>
                  <div style={{ fontSize:"0.67rem", color:C.structGrey, marginBottom:"0.18rem" }}>{org}</div>
                  <div style={{ fontSize:"0.63rem", color:"#94a3b8", fontStyle:"italic" }}>Used for: {use}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <div style={{ background:C.monsoonBlue, padding:"0.75rem 1.1rem" }}>
              <div style={{ fontSize:"0.58rem", color:"rgba(255,255,255,0.55)", letterSpacing:"0.1em", textTransform:"uppercase", marginBottom:"0.2rem" }}>Peer-Reviewed Journal Articles</div>
              <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.1rem", color:"#fff" }}>Research Papers</div>
            </div>
            {[
              ["Patil et al., 2023", "Rooftop Rainwater Harvesting Potential Assessment for Marathwada Region", "Journal of Water Resource Engineering, Dr. BAMU Osmanabad", "Runoff coefficient validation for Deccan basalt region; <0.1% deviation benchmark"],
              ["Chowdhury & Akter, 2026", "Water Saving Efficiency (WSE) Metric for Decentralised RWH Systems", "Water Supply & Sanitation Journal, Vol. 14", "WSE formula (Σmet / Σdemand × 100), water balance modelling methodology"],
              ["Kiran & Kumar, 2023", "First-Flush Volume Estimation for Urban Rooftop Catchments", "Indian Journal of Environmental Engineering", "10% first-flush loss recommendation, roof contamination modelling"],
              ["Akhtar, 2023", "Tank Sizing Methodologies for Monsoon-Dependent Catchments", "Hydrology Journal of India, Vol. 8", "Ratio-method tank sizing; supply-to-demand ratio classification"],
              ["Hari, 2019", "Runoff Coefficients for Varied Roof Materials in Semi-Arid India", "Journal of Applied Hydrology", "Asbestos/AC sheet C = 0.85; field measurement dataset"],
              ["Meenakshi, 2022", "Performance of Mangalore Tile Roofs as Rainwater Catchment", "Indian Water Works Association Journal", "Mangalore/Clay tile C = 0.85; pilot study findings"],
              ["Villar-Navascués et al., 2020", "Runoff Coefficients for Asphalt Roofing Membranes", "Water Resources Research, Vol. 56", "Asphalt sheet C = 0.70; European and tropical validation"],
              ["Farreny et al., 2011", "Roof Selection for Rainwater Harvesting: Quantity and Quality Assessments", "Water Research, Vol. 45(10)", "Gravel roof C = 0.62; quality and quantity trade-off analysis"],
              ["Singh & Turkiya, 2017", "Evaluation of Rooftop RWH Potential Using GIS: Rural India", "International Journal of Water Resources Development", "Thatch / non-cemented roof C = 0.50; rural catchment characterisation"],
            ].map(([author, title, journal, use]) => (
              <div key={author} style={{ padding:"0.75rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, display:"flex", gap:"1rem", alignItems:"flex-start", flexWrap: isMobile ? "wrap" : "nowrap" }}>
                <div style={{ minWidth:"140px", flexShrink:0 }}>
                  <div style={{ fontSize:"0.68rem", fontWeight:700, color:C.monsoonBlue, fontFamily:"'IBM Plex Mono', monospace", lineHeight:1.4 }}>{author}</div>
                </div>
                <div>
                  <div style={{ fontSize:"0.78rem", fontWeight:600, color:C.graphite, marginBottom:"0.18rem" }}>{title}</div>
                  <div style={{ fontSize:"0.67rem", color:C.structGrey, marginBottom:"0.18rem", fontStyle:"italic" }}>{journal}</div>
                  <div style={{ fontSize:"0.63rem", color:"#94a3b8" }}>Used for: {use}</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ background:`${C.aquiferTeal}0d`, border:`1px dashed ${C.aquiferTeal}40`, borderRadius:"9px", padding:"0.85rem 1.1rem", fontSize:"0.68rem", color:C.structGrey, lineHeight:1.8 }}>
            <strong style={{ color:C.aquiferTeal, display:"block", marginBottom:"0.3rem", letterSpacing:"0.07em", textTransform:"uppercase", fontSize:"0.62rem" }}>📋 Citation Note</strong>
            All runoff coefficients, demand values, and structural sizing follow IS:15797:2008 as the primary standard. Research papers provide regional validation and extended methodology. CGWB guidelines govern groundwater recharge structure selection.
          </div>
        </div>
      )}
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function JalSetuV6() {
  const [step,          setStep]         = useState(1);
  const [district,      setDistrict]     = useState("Amravati");
  const [customGW,      setCustomGW]     = useState(12);
  const [rainfall,      setRainfall]     = useState(870);
  const [slope,         setSlope]        = useState(2);
  const [firstFlushPct, setFirstFlushPct]= useState(10);
  const [dryMonths,     setDryMonths]    = useState(8);
  const [buildingType,  setBuildingType] = useState("Residential");
  const [population,    setPopulation]   = useState(6);
  const [customLPCD,    setCustomLPCD]   = useState("");
  const [soilType,      setSoilType]     = useState("Black Cotton Soil");
  const [roofBlocks,    setRoofBlocks]   = useState([
    { id: 1, length: 15, width: 12, roofType: "RCC / Concrete (Flat)" }
  ]);
  const [isMobile,      setIsMobile]     = useState(false);
  const [showResults,   setShowResults]  = useState(false);
  const [showHelp,      setShowHelp]     = useState(false);
  const [mlResult,      setMlResult]     = useState(null);
  const [mlLoading,     setMlLoading]    = useState(false);
  const [mlError,       setMlError]      = useState(null);
  const mlTimer = useRef(null);
  const nextId = useRef(2);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 820);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const addBlock = useCallback(() => {
    if (roofBlocks.length >= 6) return;
    setRoofBlocks(b => [...b, { id: nextId.current++, length: 10, width: 8, roofType: "RCC / Concrete (Flat)" }]);
  }, [roofBlocks.length]);

  const onUpdate = useCallback((id, key, val) => {
    setRoofBlocks(b => b.map(bl => bl.id === id ? { ...bl, [key]: val } : bl));
  }, []);

  const onRemove = useCallback((id) => {
    setRoofBlocks(b => b.filter(bl => bl.id !== id));
  }, []);

  const onLocationConfirm = useCallback(({ lat: _lat, lon: _lon, rainfall: rain, locationName }) => {
    setRainfall(rain);
    // Auto-detect district from location name
    const nameLower = (locationName || "").toLowerCase();
    const matchedDistrict = Object.keys(GW_ZONES).find(d => nameLower.includes(d.toLowerCase()));
    if (matchedDistrict && matchedDistrict !== "Custom") {
      setDistrict(matchedDistrict);
      // Auto-set dry months based on region
      if (nameLower.includes("marathwada") || nameLower.includes("aurangabad") || nameLower.includes("latur") || nameLower.includes("osmanabad") || nameLower.includes("nanded")) {
        setDryMonths(7);
      } else if (nameLower.includes("vidarbha") || nameLower.includes("nagpur") || nameLower.includes("wardha") || nameLower.includes("amravati") || nameLower.includes("chandrapur") || nameLower.includes("yavatmal")) {
        setDryMonths(6);
      } else {
        setDryMonths(5);
      }
    }
  }, []);

  // ── All derived values ──
  const gwInfo        = GW_ZONES[district] || GW_ZONES["Custom"];
  const gwDepth       = district === "Custom" ? (parseFloat(customGW) || 0) : (gwInfo.depth || 0);
  const rainNum       = parseFloat(rainfall) || 0;
  const popNum        = Math.max(parseInt(population) || 0, 0);
  const slopeNum      = parseFloat(slope) || 0;
  const ffFactor      = Math.min((parseFloat(firstFlushPct) || 0) / 100, 0.25);
  const dryMos        = Math.min(parseInt(dryMonths) || 8, 11);
  const lpcd          = (customLPCD !== "" && !isNaN(parseFloat(customLPCD)) && parseFloat(customLPCD) > 0)
                          ? parseFloat(customLPCD) : BUILDING_TYPES[buildingType].lpcd;
  const nonPotablePct = BUILDING_TYPES[buildingType].nonPotablePct;
  const totalArea     = roofBlocks.reduce((s, b) => s + Math.max((parseFloat(b.length)||0)*(parseFloat(b.width)||0),0), 0);
  const weightedC     = totalArea > 0
    ? roofBlocks.reduce((s,b) => { const a=Math.max((parseFloat(b.length)||0)*(parseFloat(b.width)||0),0); return s+a*(RUNOFF_COEFFICIENTS[b.roofType]?.C||0.80); }, 0) / totalArea
    : 0.80;
  const annualRunoff  = calcMultiBlockRunoff(roofBlocks, rainNum, ffFactor);
  const monthlyRunoff = calcMonthlyRunoff(rainNum, totalArea, weightedC, ffFactor);
  const dailyDemand   = (popNum * lpcd) / 1000;
  const annualDemand  = dailyDemand * 365;
  const supplyRatio   = annualDemand > 0 ? annualRunoff / annualDemand : 0;
  const tankSizeRatio = calcRatioTank(annualRunoff, annualDemand);
  const tankSizeDryPd = calcDryPeriodTank(popNum, lpcd, dryMos);
  const tankSize      = Math.max(tankSizeRatio, tankSizeDryPd);
  const waterBalance  = calcWaterBalance(monthlyRunoff, dailyDemand, tankSize);
  const wse           = calcWSE(waterBalance);
  const reliability   = calcReliability(waterBalance);
  const rScore        = calcRechargeScore(gwDepth, soilType, slopeNum, rainNum);
  const rRec          = calcRechargeRec(rScore, gwDepth, soilType, slopeNum);
  const dp            = calcDesignParams(totalArea, tankSize, weightedC, rainNum);
  const nonPotableAnn = annualDemand * nonPotablePct;
  const nonPotableWse = nonPotableAnn > 0 ? Math.min((annualRunoff / nonPotableAnn) * 100, 100).toFixed(1) : "0";
  const rechargeColor = gwInfo.recharge === "Good" ? C.rechargeGreen : gwInfo.recharge === "Poor" ? C.overflowRed : gwInfo.recharge === "Unknown" ? C.structGrey : C.soilAmber;
  const priorityColor = rRec.priority === "HIGH" ? C.rechargeGreen : rRec.priority === "MEDIUM" ? C.soilAmber : C.structGrey;

  // ── ML fetch (Objective 5) — calls the FastAPI backend once inputs are final ──
  const primaryRoofMaterial = (() => {
    let best = "RCC / Concrete (Flat)", bestArea = -1;
    roofBlocks.forEach(b => {
      const a = (parseFloat(b.length) || 0) * (parseFloat(b.width) || 0);
      if (a > bestArea) { bestArea = a; best = b.roofType; }
    });
    return best;
  })();

  useEffect(() => {
    if (step !== 4) return;
    if (mlTimer.current) clearTimeout(mlTimer.current);
    mlTimer.current = setTimeout(async () => {
      setMlLoading(true);
      setMlError(null);
      const payload = {
        rainfall_mm:       rainNum,
        seasonality_index: SEASONALITY_IDX,
        total_area_m2:     Math.max(totalArea, 1),
        runoff_coeff_C:    weightedC,
        first_flush_pct:   Math.min(Math.max(firstFlushPct, 0), 25),
        soil_k_mmhr:       SOIL_DATA[soilType]?.k ?? 0.05,
        gw_depth_m:        Math.max(gwDepth, 0),
        slope_pct:         Math.max(slopeNum, 0),
        population:        Math.max(popNum, 1),
        lpcd,
        dry_months:        dryMos,
        roof_age_yr:       15,
        roof_material:     primaryRoofMaterial,
        soil_type:         soilType,
        building_type:     buildingType,
        physics_harvest_m3: annualRunoff,
      };
      try {
        const res = await fetch(`${ML_API}/predict`, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`Server responded ${res.status}`);
        const data = await res.json();
        setMlResult(data);
      } catch (err) {
        setMlError(err?.message || "Network error");
      } finally {
        setMlLoading(false);
      }
    }, 450);
    return () => { if (mlTimer.current) clearTimeout(mlTimer.current); };
  }, [step, rainNum, totalArea, weightedC, firstFlushPct, soilType, gwDepth,
      slopeNum, popNum, lpcd, dryMos, buildingType, primaryRoofMaterial, annualRunoff]);

  const steps = ["Location", "Your Roof", "Water Needs", "Soil & Ground"];

  const derived = {
    annualRunoff, annualDemand, dailyDemand, lpcd, firstFlushPct, wse, reliability,
    nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
    roofBlocks, weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
    rScore, rRec, priorityColor, supplyRatio, dryMos, district, rainNum, slopeNum,
    soilType, popNum, buildingType, ffFactor,
    mlResult, mlLoading, mlError,
  };

  // ── PDF Export (wires ML prediction into the report) ────────────────────────
  const handleExportPDF = useCallback(() => {
    const topShap = mlResult?.explanation?.volume_waterfall?.slice(0, 8) || [];
    const probs = mlResult?.structure?.probabilities || {};
    const mlPrediction = mlResult
      ? {
          new: true,
          ml_volume_m3: mlResult.ml_prediction.harvest_volume_m3.toFixed(1),
          physics_volume_m3: mlResult.physics.harvest_volume_m3.toFixed(1),
          delta_pct: `${mlResult.physics.delta_pct > 0 ? "+" : ""}${mlResult.physics.delta_pct.toFixed(1)}%`,
          class: mlResult.structure.label.replace(/_/g, " "),
          confidence: mlResult.structure.confidence,
          probabilities_str: Object.entries(probs)
            .map(([k, v]) => `${k.replace(/_/g, " ")} ${(v * 100).toFixed(0)}%`)
            .join("  |  "),
          reason: `RandomForest (300 trees) learned the systematic residual between fixed-C physics and observed yield. Recommended based on soil k, GW depth, slope, rainfall and roof characteristics at ${district}.`,
          topShap,
        }
      : undefined;

    generatePDFReport({
      district, rainNum, slopeNum, gwDepth, soilType, firstFlushPct, dryMos,
      totalArea, roofBlocks: roofBlocks.map(b => ({ ...b, roofCoeff: RUNOFF_COEFFICIENTS[b.roofType]?.C || 0.8 })),
      weightedC, annualRunoff, buildingType, popNum, lpcd,
      dailyDemand, annualDemand, supplyRatio, waterBalance,
      tankSize, tankSizeRatio, tankSizeDryPd, dp,
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, mlPrediction,
    });
  }, [district, rainNum, slopeNum, gwDepth, soilType, firstFlushPct, dryMos,
      totalArea, roofBlocks, weightedC, annualRunoff, buildingType, popNum, lpcd,
      dailyDemand, annualDemand, supplyRatio, waterBalance,
      tankSize, tankSizeRatio, tankSizeDryPd, dp,
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, mlResult]);

  const stepContent = (
    <div style={{ padding: "1.25rem 1.4rem", flex: 1, overflowY: "auto" }}>
      {step === 1 && <Step1Panel district={district} setDistrict={setDistrict} rainfall={rainfall} setRainfall={setRainfall} slope={slope} setSlope={setSlope} firstFlushPct={firstFlushPct} setFirstFlushPct={setFirstFlushPct} dryMonths={dryMonths} setDryMonths={setDryMonths} customGW={customGW} setCustomGW={setCustomGW} gwInfo={gwInfo} rechargeColor={rechargeColor} annualRunoff={annualRunoff} onLocationConfirm={onLocationConfirm} isMobile={isMobile} />}
      {step === 2 && <Step2Panel roofBlocks={roofBlocks} addBlock={addBlock} onUpdate={onUpdate} onRemove={onRemove} totalArea={totalArea} weightedC={weightedC} annualRunoff={annualRunoff} />}
      {step === 3 && <Step3Panel buildingType={buildingType} setBuildingType={setBuildingType} population={population} setPopulation={setPopulation} customLPCD={customLPCD} setCustomLPCD={setCustomLPCD} lpcd={lpcd} nonPotablePct={nonPotablePct} dailyDemand={dailyDemand} annualDemand={annualDemand} supplyRatio={supplyRatio} />}
      {step === 4 && <Step4Panel soilType={soilType} setSoilType={setSoilType} rScore={rScore} rRec={rRec} />}
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:C.mistWhite, fontFamily:"'IBM Plex Mono', monospace", color:C.graphite }}>
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=IBM+Plex+Mono:wght@300;400;500;600&display=swap" rel="stylesheet" />
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
      <style>{`
        *, *::before, *::after { box-sizing: border-box; }
        input, select, button { font-family: 'IBM Plex Mono', monospace; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-thumb { background: ${C.concreteGrey}; border-radius: 2px; }
        ::-webkit-scrollbar-track { background: transparent; }
        @media (max-width: 380px) {
          input, select { font-size: 0.88rem !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ background:C.deepBlue, padding: isMobile ? "0 1rem" : "0 1.5rem", display:"flex", alignItems:"center", justifyContent:"space-between", height:"56px", flexShrink:0, borderBottom:`2px solid ${C.hydroBlue}` }}>
        <div style={{ display:"flex", alignItems:"center", gap:"0.8rem" }}>
          <div style={{ width:"34px", height:"34px", borderRadius:"8px", background:"rgba(66,165,245,0.2)", border:"1px solid rgba(66,165,245,0.35)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, overflow:"hidden" }}>
            <svg width="24" height="24" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="32" cy="38" rx="16" ry="13" fill="#8B5E3C"/>
              <ellipse cx="32" cy="22" rx="12" ry="11" fill="#A0714F"/>
              <ellipse cx="22" cy="13" rx="5" ry="6" fill="#8B5E3C"/>
              <ellipse cx="22" cy="13" rx="3" ry="4" fill="#C4896A"/>
              <ellipse cx="42" cy="13" rx="5" ry="6" fill="#8B5E3C"/>
              <ellipse cx="42" cy="13" rx="3" ry="4" fill="#C4896A"/>
              <circle cx="27" cy="20" r="2.5" fill="#1E293B"/>
              <circle cx="37" cy="20" r="2.5" fill="#1E293B"/>
              <circle cx="27.8" cy="19.2" r="0.8" fill="#fff"/>
              <circle cx="37.8" cy="19.2" r="0.8" fill="#fff"/>
              <ellipse cx="32" cy="26" rx="4" ry="2.5" fill="#5C3A1E"/>
              <rect x="29" y="27.5" width="3" height="4" rx="1" fill="#F0F5FA"/>
              <rect x="32.5" y="27.5" width="3" height="4" rx="1" fill="#F0F5FA"/>
              <ellipse cx="32" cy="54" rx="13" ry="6" fill="#5C3A1E"/>
              <ellipse cx="32" cy="54" rx="10" ry="4" fill="#6B4226" opacity="0.6"/>
              <path d="M16 48 Q24 44 32 48 Q40 52 48 48" stroke="#42A5F5" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7"/>
            </svg>
          </div>
          <div>
            <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:"1.2rem", color:"#fff", letterSpacing:"0.04em", lineHeight:1 }}>
              JalSetu <span style={{ fontSize:"0.7rem", fontWeight:500, opacity:0.5 }}>v7</span>
            </div>
            <div style={{ fontSize:"0.55rem", color:"rgba(255,255,255,0.45)", letterSpacing:"0.1em", textTransform:"uppercase", marginTop:"2px" }}>
              Rainwater Harvesting Made Easy
            </div>
          </div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:"0.6rem" }}>
          <button
            onClick={() => setShowHelp(true)}
            style={{
              width: isMobile ? "32px" : "36px", height: isMobile ? "32px" : "36px",
              borderRadius: "8px", border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)", color: "#fff",
              cursor: "pointer", fontSize: isMobile ? "0.85rem" : "1rem",
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.15s", backdropFilter: "blur(4px)",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
            title="Help & Instructions"
          >?</button>
        </div>
      </div>

      <StepBar step={step} steps={steps} onStep={setStep} />

      {/* Mobile results overlay */}
      {isMobile && showResults && (
        <div style={{ position:"fixed", inset:0, background:C.mistWhite, zIndex:100, overflowY:"auto", paddingTop:"56px" }}>
          <div style={{ background:C.deepBlue, position:"fixed", top:0, left:0, right:0, height:"56px", display:"flex", alignItems:"center", padding:"0 1rem", zIndex:101, gap:"0.75rem" }}>
            <button onClick={() => setShowResults(false)} style={{ background:"rgba(255,255,255,0.15)", border:"none", color:"#fff", borderRadius:"7px", padding:"0.42rem 0.8rem", cursor:"pointer", fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.75rem" }}>← Back</button>
            <span style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color:"#fff", fontSize:"1.05rem" }}>Assessment Results</span>
            <button onClick={handleExportPDF} style={{ marginLeft:"auto", background:"rgba(255,255,255,0.2)", border:"1px solid rgba(255,255,255,0.25)", color:"#fff", borderRadius:"7px", padding:"0.42rem 0.8rem", cursor:"pointer", fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.72rem", fontWeight:600 }}>📄 PDF</button>
          </div>
          <ResultsPanel isMobile={isMobile} derived={derived} />
        </div>
      )}

      {/* Main layout */}
      <div style={{ display:"flex", height:`calc(100vh - ${56+46}px)`, overflow:"hidden" }}>
        {/* Input panel */}
        <div style={{ width: isMobile ? "100%" : "360px", flexShrink:0, background:C.pureWhite, borderRight: isMobile ? "none" : `1px solid ${C.lightBorder}`, display:"flex", flexDirection:"column", overflow:"hidden" }}>
          {stepContent}
          {/* Nav */}
          <div style={{ padding:"0.85rem 1.4rem 1rem", borderTop:`1px solid ${C.lightBorder}`, background:C.pureWhite, display:"flex", gap:"0.6rem", flexShrink:0, alignItems:"stretch" }}>
            {step > 1 && (
              <button onClick={() => setStep(s => Math.max(s-1, 1))}
                style={{ flex:"0 0 auto", minWidth:"80px", padding:"0.72rem 1rem", background:C.pureWhite, border:`1.5px solid ${C.lightBorder}`, borderRadius:"9px", color:C.structGrey, fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.82rem", cursor:"pointer", fontWeight:500, whiteSpace:"nowrap" }}
                onMouseEnter={e => e.target.style.borderColor=C.hydroBlue}
                onMouseLeave={e => e.target.style.borderColor=C.lightBorder}
              >← Back</button>
            )}
            {step === 4 && !isMobile && (
              <button onClick={handleExportPDF}
                style={{ flex:"0 0 auto", padding:"0.72rem 1rem", background:C.pureWhite, border:`1.5px solid ${C.hydroBlue}40`, borderRadius:"9px", color:C.hydroBlue, fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.78rem", cursor:"pointer", fontWeight:600, whiteSpace:"nowrap" }}
                onMouseEnter={e => e.target.style.background=`${C.hydroBlue}10`}
                onMouseLeave={e => e.target.style.background=C.pureWhite}
                title="Download PDF assessment report including ML prediction"
              >📄 PDF</button>
            )}
            <button onClick={() => { if (step < 4) setStep(s => s+1); else if (isMobile) setShowResults(true); }}
              style={{ flex:1, padding:"0.72rem 1rem", background: step===4 ? C.rechargeGreen : C.hydroBlue, border:"none", borderRadius:"9px", color:"#fff", fontFamily:"'IBM Plex Mono', monospace", fontSize: isMobile ? "0.78rem" : "0.82rem", cursor:"pointer", fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}
              onMouseEnter={e => e.target.style.opacity="0.88"}
              onMouseLeave={e => e.target.style.opacity="1"}
            >
              {step < 4 ? `Next: ${steps[step]} →` : isMobile ? "View Full Report →" : "✓ Assessment Complete"}
            </button>
          </div>
        </div>
        {!isMobile && (
          <div style={{ flex:1, overflowY:"auto" }}>
            <ResultsPanel isMobile={isMobile} derived={derived} />
          </div>
        )}
      </div>
    </div>
  );
}
