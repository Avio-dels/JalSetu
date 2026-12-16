import { useCallback } from "react";
import { C, BUILDING_TYPES, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableInput, StableSelect } from "../ui";

export default function Step3Panel({ buildingType, setBuildingType, population, setPopulation, customLPCD, setCustomLPCD,
  _lpcd, _nonPotablePct, dailyDemand, annualDemand, supplyRatio }) {
  const onPop = useCallback((v) => setPopulation(v), [setPopulation]);
  const onLPCD = useCallback((v) => setCustomLPCD(v), [setCustomLPCD]);

  const ratioColor = supplyRatio >= 1 ? C.rechargeGreen : supplyRatio >= 0.5 ? C.soilAmber : C.overflowRed;
  const ratioLabel = supplyRatio >= 1 ? "Sufficient" : supplyRatio >= 0.5 ? "Partial" : "Insufficient";

  return (
    <div>
      <SecTitle icon="🏠">Water Demand Assessment</SecTitle>

      <div style={fieldWrap}>
        <label style={labelStyle}>Building Type</label>
        <StableSelect value={buildingType} onChange={setBuildingType} options={Object.keys(BUILDING_TYPES)} />
        <div style={noteStyle}>Sets default LPCD water demand per IS:1172</div>
      </div>

      {/* Default values card */}
      <div style={{
        background: `linear-gradient(135deg, ${C.monsoonBlue}06, ${C.wseViolet}04)`,
        border: `1px solid ${C.monsoonBlue}15`, borderRadius: "12px",
        padding: "1rem 1.1rem", marginBottom: "1.25rem",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.structGrey, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.5rem", fontWeight: 700,
          display: "flex", alignItems: "center", gap: "0.4rem",
        }}>
          <span style={{ fontSize: "0.8rem" }}>📐</span> IS:1172 Default Values
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem", marginBottom: "0.3rem" }}>
          <span style={{ color: C.structGrey }}>Default LPCD</span>
          <strong style={{ color: C.monsoonBlue, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.95rem" }}>
            {BUILDING_TYPES[buildingType].lpcd} L/day/person
          </strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.78rem" }}>
          <span style={{ color: C.structGrey }}>Non-Potable Fraction</span>
          <strong style={{ color: C.wseViolet, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.95rem" }}>
            {(BUILDING_TYPES[buildingType].nonPotablePct * 100).toFixed(0)}%
          </strong>
        </div>
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Occupants / Population</label>
        <StableInput key="population" initialValue={population} onCommit={onPop} suffix="pax" placeholder="e.g. 6" min={1} max={10000} />
      </div>

      <div style={fieldWrap}>
        <label style={labelStyle}>Custom LPCD (optional)</label>
        <StableInput key="customLPCD" initialValue={customLPCD} onCommit={onLPCD} suffix="L/d" placeholder={`Default: ${BUILDING_TYPES[buildingType].lpcd}`} min={1} max={1000} />
        <div style={noteStyle}>Leave blank to use IS:1172 default for {buildingType}</div>
      </div>

      {/* Demand Summary */}
      <div style={{
        background: `linear-gradient(135deg, ${C.aquiferTeal}08, ${C.soilAmber}05)`,
        border: `1px solid ${C.aquiferTeal}20`, borderRadius: "12px",
        padding: "1rem 1.1rem",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.aquiferTeal, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.5rem", fontWeight: 700,
          display: "flex", alignItems: "center", gap: "0.4rem",
        }}>
          <span style={{ fontSize: "0.85rem" }}>📊</span> Demand Summary
        </div>
        {[
          ["Daily Demand", `${(dailyDemand * 1000).toFixed(0)} L/day`, C.soilAmber],
          ["Annual Demand", `${annualDemand.toFixed(0)} m³/yr`, C.soilAmber],
        ].map(([k, v, col]) => (
          <div key={k} style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            fontSize: "0.8rem", padding: "0.25rem 0", borderBottom: `1px solid ${C.lightBorder}60`,
          }}>
            <span style={{ color: C.structGrey }}>{k}</span>
            <strong style={{ color: col, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.95rem" }}>{v}</strong>
          </div>
        ))}
        {/* Supply ratio with visual indicator */}
        <div style={{ marginTop: "0.6rem", padding: "0.5rem", background: `${ratioColor}08`, borderRadius: "8px", border: `1px solid ${ratioColor}20` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
            <span style={{ fontSize: "0.72rem", color: C.structGrey }}>Supply/Demand Ratio</span>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              <span style={{
                fontSize: "0.55rem", color: ratioColor, background: `${ratioColor}15`,
                border: `1px solid ${ratioColor}30`, borderRadius: "4px", padding: "0.1rem 0.4rem",
                fontWeight: 700, letterSpacing: "0.05em",
              }}>{ratioLabel}</span>
              <strong style={{ color: ratioColor, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "1.1rem" }}>
                {supplyRatio.toFixed(2)}
              </strong>
            </div>
          </div>
          <div style={{ width: "100%", height: "5px", borderRadius: "3px", background: C.lightBorder, overflow: "hidden" }}>
            <div style={{
              height: "100%", width: `${Math.min(supplyRatio * 100, 100)}%`,
              background: `linear-gradient(90deg, ${C.overflowRed}, ${C.soilAmber}, ${C.rechargeGreen})`,
              borderRadius: "3px", transition: "width 0.4s ease",
            }} />
          </div>
        </div>
      </div>
    </div>
  );
}
