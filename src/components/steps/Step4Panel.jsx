import { C, SOIL_DATA, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableSelect } from "../ui";

export default function Step4Panel({ soilType, setSoilType, rScore, rRec }) {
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
