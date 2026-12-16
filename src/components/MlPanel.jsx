import { C } from "../constants";
import { MetricCard, SecTitle } from "./ui";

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

export default function MlPanel({ ml, loading, error, isMobile }) {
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
            Confidence: {(structure.confidence*100).toFixed(0)}% · test-set Accuracy 95.0%, F1-macro 0.760.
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
            Feature values shown are raw inputs; Green=↑ prediction, Red=↓. Global importance: physics_harvest_m3 › seasonality_index › roof_age_yr › soil_k_mmhr › rainfall_mm.
          </div>
        </>
      )}

      {/* ── Model metadata ── */}
      {card(
        C.panelGrey, C.lightBorder,
        <SecTitle color={C.structGrey} icon="📚">Model Card — Explainable ML Layer</SecTitle>,
        <div style={{ fontSize:"0.65rem", color:C.structGrey, lineHeight:1.8 }}>
          Volume regressor: RandomForest (100 trees, min_samples_leaf=5; physics prediction as feature) — test R² 0.995, MAE 2.9 m³ — beats fixed-C physics
          (R² 0.874, MAE 17.2 m³) by <strong style={{ color:C.rechargeGreen }}>83%</strong> on MAE. Trained on 6,528 building×station-year
          rows across 49 pan-India stations (2005–2021 real rainfall from Open-Meteo, IS:15797/CGWB coefficients).
          SHAP uses TreeSHAP — exact, game-theoretic feature attribution. Generated by Objectives 1–4 pipeline.
        </div>
      )}
    </div>
  );
}
