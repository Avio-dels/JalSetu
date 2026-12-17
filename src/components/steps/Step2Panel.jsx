import { useCallback } from "react";
import { C, fieldWrap, labelStyle, noteStyle } from "../../constants";
import { SecTitle, RoofBlockRow, StableInput } from "../ui";

export default function Step2Panel({ roofBlocks, addBlock, onUpdate, onRemove, totalArea, weightedC, annualRunoff, roofAge, setRoofAge }) {
  const onRoofAge = useCallback((v) => setRoofAge(v), [setRoofAge]);

  return (
    <div>
      <SecTitle icon="🏗️">Roof Catchment Blocks</SecTitle>
      <div style={{
        fontSize: "0.73rem", color: C.structGrey, marginBottom: "1.1rem", lineHeight: 1.6,
        background: C.panelGrey, borderRadius: "10px", padding: "0.75rem 0.9rem",
        borderLeft: `3px solid ${C.hydroBlue}`,
      }}>
        Enter each roof section separately. Different wings or levels of a building can be added as separate blocks.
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
        <button onClick={addBlock} style={{
          width: "100%", padding: "0.75rem",
          background: `linear-gradient(135deg, ${C.aquiferTeal}08, ${C.hydroBlue}06)`,
          border: `2px dashed ${C.aquiferTeal}40`, borderRadius: "14px",
          color: C.aquiferTeal, fontFamily: "'IBM Plex Mono', monospace",
          fontSize: "0.82rem", cursor: "pointer", fontWeight: 700,
          marginBottom: "1rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem",
          transition: "all 0.2s ease",
        }}
        onMouseEnter={e => { e.currentTarget.style.borderColor = C.aquiferTeal; e.currentTarget.style.background = `${C.aquiferTeal}12`; }}
        onMouseLeave={e => { e.currentTarget.style.borderColor = `${C.aquiferTeal}40`; e.currentTarget.style.background = `linear-gradient(135deg, ${C.aquiferTeal}08, ${C.hydroBlue}06)`; }}
        >
          <span style={{ fontSize: "1.1rem" }}>+</span> Add Roof Block ({roofBlocks.length}/6)
        </button>
      )}

      <div style={fieldWrap}>
        <label style={labelStyle}>Roof Age (years)</label>
        <StableInput key="roofAge" initialValue={roofAge} onCommit={onRoofAge} suffix="yrs" placeholder="e.g. 20" min={0} max={50} />
        <div style={noteStyle}>Older roofs lose more rainwater to cracks and surface wear — used by the AI estimate</div>
      </div>

      {/* Summary */}
      <div style={{
        background: `linear-gradient(135deg, ${C.hydroBlue}06, ${C.aquiferTeal}04)`,
        border: `1px solid ${C.hydroBlue}15`, borderRadius: "14px",
        padding: "1rem 1.1rem", transition: "all 0.2s ease",
      }}>
        <div style={{
          fontSize: "0.6rem", color: C.hydroBlue, letterSpacing: "0.1em",
          textTransform: "uppercase", marginBottom: "0.6rem", fontWeight: 700,
        }}>Summary</div>
        {[["Total Catchment Area", `${totalArea.toFixed(1)} m²`, C.hydroBlue],
          ["Weighted Avg. C", weightedC.toFixed(3), C.rechargeGreen],
          ["Est. Annual Runoff", `${annualRunoff.toFixed(1)} m³`, C.monsoonBlue]
        ].map(([k, v, col]) => (
          <div key={k} style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            fontSize: "0.8rem", padding: "0.3rem 0", borderBottom: `1px solid ${C.lightBorder}80`,
          }}>
            <span style={{ color: C.structGrey }}>{k}</span>
            <strong style={{ color: col, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.95rem" }}>{v}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
