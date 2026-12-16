import { C, SOIL_DATA, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, StableSelect } from "../ui";

export default function Step4Panel({ soilType, setSoilType, rScore, rRec }) {
  return (
    <div>
      <SecTitle icon="🪨">Subsurface Conditions</SecTitle>

      <div style={fieldWrap}>
        <label style={labelStyle}>Soil Type</label>
        <StableSelect value={soilType} onChange={setSoilType} options={Object.keys(SOIL_DATA)} />
        <div style={noteStyle}>Determines percolation rate and recharge viability</div>
      </div>

      {/* Permeability class */}
      <div style={{
        background: `${SOIL_DATA[soilType].color}08`, border: `1px solid ${SOIL_DATA[soilType].color}25`,
        borderRadius: "12px", padding: "1rem 1.1rem", marginBottom: "1.25rem",
        transition: "all 0.3s ease",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.structGrey, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.5rem", fontWeight: 600,
        }}>Permeability Class</div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div style={{
            width: "14px", height: "14px", borderRadius: "50%",
            background: SOIL_DATA[soilType].color, flexShrink: 0,
            boxShadow: `0 0 0 3px ${SOIL_DATA[soilType].color}25`,
          }} />
          <span style={{
            fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700,
            fontSize: "1.15rem", color: SOIL_DATA[soilType].color,
          }}>{SOIL_DATA[soilType].label}</span>
          <span style={{
            marginLeft: "auto", color: C.structGrey, fontSize: "0.75rem",
            fontFamily: "'IBM Plex Mono', monospace",
          }}>k = {SOIL_DATA[soilType].k} mm/hr</span>
        </div>
        {/* Visual permeability bar */}
        <div style={{ marginTop: "0.6rem" }}>
          <div style={{ width: "100%", height: "4px", borderRadius: "2px", background: C.lightBorder, overflow: "hidden" }}>
            <div style={{
              height: "100%", width: `${Math.min((SOIL_DATA[soilType].k / 15) * 100, 100)}%`,
              background: `linear-gradient(90deg, ${C.overflowRed}, ${C.soilAmber}, ${C.rechargeGreen})`,
              borderRadius: "2px", transition: "width 0.4s ease",
            }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.2rem" }}>
            <span style={{ fontSize: "0.55rem", color: C.overflowRed }}>Low</span>
            <span style={{ fontSize: "0.55rem", color: C.rechargeGreen }}>High</span>
          </div>
        </div>
      </div>

      {/* Recharge Preview */}
      <div style={{
        background: C.panelGrey, border: `1px solid ${C.lightBorder}`,
        borderRadius: "12px", padding: "1rem 1.1rem", marginBottom: "1.25rem",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.structGrey, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.6rem", fontWeight: 700,
          display: "flex", alignItems: "center", gap: "0.4rem",
        }}>
          <span style={{ fontSize: "0.8rem" }}>⚡</span> Recharge Preview
        </div>
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          fontSize: "0.8rem", marginBottom: "0.3rem",
        }}>
          <span style={{ color: C.structGrey }}>Recharge Score</span>
          <strong style={{
            color: rScore >= 70 ? C.rechargeGreen : rScore >= 40 ? C.soilAmber : C.overflowRed,
            fontFamily: "'Barlow Condensed', sans-serif", fontSize: "1.1rem",
          }}>{rScore}/100</strong>
        </div>
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          fontSize: "0.8rem", marginBottom: "0.4rem",
        }}>
          <span style={{ color: C.structGrey }}>Recommended</span>
          <strong style={{ color: C.hydroBlue, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.95rem" }}>{rRec.type}</strong>
        </div>
        <div style={{
          fontSize: "0.7rem", color: C.structGrey, lineHeight: 1.6,
          padding: "0.5rem 0", borderTop: `1px solid ${C.lightBorder}`,
        }}>{rRec.reason}</div>
      </div>

      {/* Equations reference */}
      <div style={{
        background: `linear-gradient(135deg, ${C.hydroBlue}06, ${C.aquiferTeal}04)`,
        border: `1px dashed ${C.hydroBlue}20`, borderRadius: "12px",
        padding: "1rem 1.1rem",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.aquiferTeal, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.5rem", fontWeight: 700,
        }}>Key Equations</div>
        <div style={{
          fontSize: "0.72rem", color: C.graphite, lineHeight: 2.2,
          fontFamily: "'IBM Plex Mono', monospace",
        }}>
          <div style={{ padding: "0.15rem 0", borderBottom: `1px solid ${C.lightBorder}60` }}>Q = P × A × C × (1−FF) / 1000</div>
          <div style={{ padding: "0.15rem 0", borderBottom: `1px solid ${C.lightBorder}60` }}>S_t = min(max(S_(t-1)+Q_t−D_t, 0), Cap)</div>
          <div style={{ padding: "0.15rem 0", borderBottom: `1px solid ${C.lightBorder}60` }}>WSE = Σmet / Σdemand × 100</div>
          <div style={{ padding: "0.15rem 0", borderBottom: `1px solid ${C.lightBorder}60` }}>V_dry = t × n × q × 0.4</div>
          <div style={{ padding: "0.15rem 0" }}>Q_peak = C × I × A / 36</div>
        </div>
      </div>
    </div>
  );
}
