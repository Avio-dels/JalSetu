import { C } from "../../constants";
import { SecTitle, RoofBlockRow } from "../ui";

export default function Step2Panel({ roofBlocks, addBlock, onUpdate, onRemove, totalArea, weightedC, annualRunoff }) {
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
