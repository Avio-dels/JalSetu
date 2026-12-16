import { useCallback, lazy, Suspense } from "react";
import { C, GW_ZONES, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableInput, StableSelect, InfoChip } from "../ui";

// Leaflet is heavy — load the picker only when the first step is shown.
const LocationPicker = lazy(() => import("../LocationPicker"));

export default function Step1Panel({ district, setDistrict, rainfall, setRainfall, slope, setSlope,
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

      <Suspense fallback={
        <div style={{ marginBottom: "1rem", width: "100%", padding: isMobile ? "0.85rem 1rem" : "0.75rem 1.25rem", border: "2px dashed #42A5F5", borderRadius: "12px", background: "linear-gradient(135deg, #F0F7FF, #E8F4FD)", color: "#0F4C81", textAlign: "center", fontFamily: "'IBM Plex Mono', monospace", fontSize: isMobile ? "0.8rem" : "0.85rem", fontWeight: 600 }}>
          Loading location picker…
        </div>
      }>
        <LocationPicker onLocationConfirm={onLocationConfirm} isMobile={isMobile} />
      </Suspense>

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
