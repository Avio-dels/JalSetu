import { useCallback, lazy, Suspense } from "react";
import { C, GW_ZONES, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableInput, StableSelect, InfoChip } from "../ui";

// Leaflet is heavy — load the picker only when the first step is shown.
const LocationPicker = lazy(() => import("../LocationPicker"));

export default function Step1Panel({ district, setDistrict, rainfall, setRainfall, slope, setSlope,
  firstFlushPct, setFirstFlushPct, dryMonths, setDryMonths, customGW, setCustomGW,
  gwInfo, rechargeColor, annualRunoff, seasonalityIdx, onLocationConfirm, isMobile }) {

  const onRainfall   = useCallback((v) => setRainfall(v),   [setRainfall]);
  const onSlope      = useCallback((v) => setSlope(v),      [setSlope]);
  const onFF         = useCallback((v) => setFirstFlushPct(v), [setFirstFlushPct]);
  const onDryMonths  = useCallback((v) => setDryMonths(v),  [setDryMonths]);
  const onCustomGW   = useCallback((v) => setCustomGW(v),   [setCustomGW]);

  const ffVal = parseFloat(firstFlushPct) || 10;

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

      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", margin: "0.85rem 0 1.1rem" }}>
        <div style={{ flex: 1, height: "1px", background: C.lightBorder }} />
        <span style={{ fontSize: "0.6rem", color: C.structGrey, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600 }}>or enter manually</span>
        <div style={{ flex: 1, height: "1px", background: C.lightBorder }} />
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>District</label>
        <StableSelect value={district} onChange={setDistrict} options={Object.keys(GW_ZONES)} />
        <div style={noteStyle}>Auto-loads GW data from CGWB database</div>
      </div>

      {district === "Custom" ? (
        <div style={fieldWrap}>
          <label style={labelStyle}>Groundwater Depth (m BGL)</label>
          <StableInput key="customGW" initialValue={customGW} onCommit={onCustomGW} suffix="m" placeholder="e.g. 12" min={0} max={100} />
          <div style={noteStyle}>From CGWB report or field measurement</div>
        </div>
      ) : (
        <div style={{
          background: `linear-gradient(135deg, ${C.hydroBlue}06, ${C.aquiferTeal}06)`,
          border: `1px solid ${C.hydroBlue}15`, borderRadius: "12px",
          padding: "1rem 1.1rem", marginBottom: "1.25rem",
        }}>
          <div style={{
            fontSize: "0.6rem", color: C.hydroBlue, letterSpacing: "0.1em",
            textTransform: "uppercase", marginBottom: "0.6rem", fontWeight: 700,
            display: "flex", alignItems: "center", gap: "0.4rem",
          }}>
            <span style={{ fontSize: "0.85rem" }}>📡</span> CGWB Data Loaded
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem" }}>
            <InfoChip label="Depth" value={`${gwInfo.depth}m`} color={C.hydroBlue} />
            <InfoChip label="Aquifer" value={gwInfo.aquifer} color={C.aquiferTeal} />
            <InfoChip label="Recharge" value={gwInfo.recharge} color={rechargeColor} />
          </div>
        </div>
      )}

      <div style={fieldWrap}>
        <label style={labelStyle}>Annual Rainfall (mm)</label>
        <StableInput key="rainfall" initialValue={rainfall} onCommit={onRainfall} suffix="mm" placeholder="e.g. 870" min={100} max={5000} />
        <div style={noteStyle}>
          IMD / Open-Meteo 30-yr district average · {Math.round((seasonalityIdx ?? 0.71) * 100)}% of rain falls in the 3 wettest months
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Ground Slope (%)</label>
        <StableInput key="slope" initialValue={slope} onCommit={onSlope} suffix="%" placeholder="e.g. 2" min={0} max={50} />
        <div style={{ ...noteStyle, display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.4rem" }}>
          {[["0–2%", "Flat", C.rechargeGreen], ["2–5%", "Gentle", C.soilAmber], [">10%", "Steep", C.overflowRed]].map(([range, label, color]) => (
            <span key={range} style={{
              fontSize: "0.6rem", color, background: `${color}10`, border: `1px solid ${color}25`,
              borderRadius: "4px", padding: "0.12rem 0.4rem", fontWeight: 600,
            }}>{range} {label}</span>
          ))}
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>First-Flush Loss (%)</label>
        <StableInput key="firstFlush" initialValue={firstFlushPct} onCommit={onFF} suffix="%" placeholder="e.g. 10" min={0} max={25} />
        <div style={{ fontSize: "0.62rem", color: "#94a3b8", marginTop: "0.35rem", display: "flex", alignItems: "center", gap: "0.3rem" }}>
          <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "14px", height: "14px", borderRadius: "50%", background: C.hydroBluePale, color: C.hydroBlue, fontSize: "0.55rem", fontWeight: 700 }}>i</span>
          Recommended 10% — see References tab
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Dry Season (months)</label>
        <StableInput key="dryMonths" initialValue={dryMonths} onCommit={onDryMonths} suffix="mo" placeholder="e.g. 8" min={0} max={11} />
        <div style={noteStyle}>For dry-period tank sizing — GoI RWH Manual</div>
      </div>

      {/* Live Preview */}
      <div style={{
        background: `linear-gradient(135deg, ${C.aquiferTeal}08, ${C.hydroBlue}06)`,
        border: `1.5px dashed ${C.aquiferTeal}35`, borderRadius: "12px",
        padding: "0.9rem 1.1rem", transition: "all 0.2s ease",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.aquiferTeal, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.5rem", fontWeight: 700,
          display: "flex", alignItems: "center", gap: "0.4rem",
        }}>
          <span style={{ fontSize: "0.85rem" }}>⚡</span> Live Preview
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem", marginBottom: "0.3rem" }}>
          <span style={{ color: C.structGrey }}>Est. Annual Runoff</span>
          <strong style={{ color: C.hydroBlue, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "1.1rem" }}>{annualRunoff.toFixed(0)} m³</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem" }}>
          <span style={{ color: C.structGrey }}>First-flush deducted</span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <div style={{ width: "50px", height: "4px", borderRadius: "2px", background: C.lightBorder, overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${ffVal * 4}%`,
                background: `linear-gradient(90deg, ${C.aquiferTeal}, ${C.hydroBlue})`,
                borderRadius: "2px", transition: "width 0.3s ease",
              }} />
            </div>
            <strong style={{ color: C.aquiferTeal }}>{firstFlushPct}% ✓</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
