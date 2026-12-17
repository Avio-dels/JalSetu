import { useState } from "react";
import { C } from "../constants";
import { MetricCard, SecTitle } from "./ui";

// ─── HUMAN-FRIENDLY FEATURE NAMES ─────────────────────────────────────────────
const FEATURE_META = {
  physics_harvest_m3: {
    label: "Standard formula estimate",
    unit: "m³/yr",
    help: "The textbook calculation from roof area, rainfall and runoff share. It is the main starting point for the AI.",
  },
  seasonality_index: {
    label: "Monsoon concentration",
    unit: "",
    help: "How much of the year's rain falls in the 3 wettest months. Highly concentrated rain can mean more overflow.",
  },
  roof_age_yr: {
    label: "Roof age",
    unit: "years",
    help: "Older roofs lose more water through cracks, staining and surface wear.",
  },
  soil_k_mmhr: {
    label: "Soil absorption rate",
    unit: "mm/hr",
    help: "How quickly your soil takes in water. Faster absorption usually helps groundwater recharge.",
  },
  rainfall_mm: {
    label: "Annual rainfall",
    unit: "mm/yr",
    help: "The average amount of rain your area receives in a year.",
  },
  dry_months: {
    label: "Dry season length",
    unit: "months",
    help: "How many months of the year have very little rain.",
  },
  total_area_m2: {
    label: "Roof area",
    unit: "m²",
    help: "The total roof surface that catches rain.",
  },
  slope_pct: {
    label: "Site slope",
    unit: "%",
    help: "How steep the ground is. Steeper sites drain faster.",
  },
  first_flush_pct: {
    label: "First-flush loss",
    unit: "%",
    help: "The first rain is diverted to wash dust off the roof before collection starts.",
  },
  population: {
    label: "Building occupants",
    unit: "people",
    help: "More people usually means more water demand.",
  },
  gw_depth_m: {
    label: "Groundwater depth",
    unit: "m below ground",
    help: "How far down the water table is.",
  },
  lpcd: {
    label: "Water use per person",
    unit: "L/day",
    help: "Litres used per person per day.",
  },
  runoff_coeff_C: {
    label: "Roof runoff share",
    unit: "",
    help: "The share of rain that runs off the roof instead of soaking in or evaporating.",
  },
};

const PREFIX_META = [
  ["roof_material_", "Roof material"],
  ["soil_type_", "Soil type"],
  ["building_type_", "Building type"],
];

function getFeatureMeta(feature) {
  if (FEATURE_META[feature]) return FEATURE_META[feature];
  for (const [prefix, label] of PREFIX_META) {
    if (feature.startsWith(prefix)) {
      const value = feature.slice(prefix.length).replace(/_/g, " ");
      return {
        label: `${label}: ${value}`,
        unit: "",
        help: `Whether your ${label.toLowerCase()} is "${value}".`,
      };
    }
  }
  return {
    label: feature.replace(/_/g, " "),
    unit: "",
    help: "",
  };
}

function formatFeatureValue(entry, meta) {
  if (entry.value === null || entry.value === undefined) return "";
  const n = Number(entry.value);
  if (Number.isNaN(n)) return "";
  if (entry.feature === "seasonality_index") {
    return `${Math.round(n * 100)}% of rain in 3 wettest months`;
  }
  if (entry.feature === "runoff_coeff_C") {
    return `${n.toFixed(2)} (share of rain that runs off)`;
  }
  const formatted =
    Math.abs(n) >= 100
      ? Math.round(n).toLocaleString("en-IN")
      : Math.abs(n) >= 10
        ? n.toFixed(1).replace(/\.0$/, "")
        : n.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
  return meta.unit ? `${formatted} ${meta.unit}` : formatted;
}

// ─── STRUCTURE META ───────────────────────────────────────────────────────────
const STRUCT_META = {
  percolation_pit: {
    name: "Percolation Pit",
    color: C.aquiferTeal,
    icon: "🕳️",
    plain: "A shallow pit filled with gravel and sand that lets rainwater soak into the ground and recharge groundwater.",
    bestFor: "Best when soil drains reasonably well and groundwater is not too close to the surface.",
  },
  storage_tank: {
    name: "Storage Tank",
    color: C.monsoonBlue,
    icon: "🛢️",
    plain: "A tank that stores filtered rainwater so you can use it later during dry months.",
    bestFor: "Best when the ground absorbs water slowly or the water table is close to the surface.",
  },
  recharge_trench: {
    name: "Recharge Trench",
    color: C.soilAmber,
    icon: "〰️",
    plain: "A long, shallow trench along the slope that slows rainwater down and gives it time to soak in.",
    bestFor: "Best for steeper sites where water runs off quickly.",
  },
};

function getStructMeta(label) {
  return (
    STRUCT_META[label] || {
      name: label.replace(/_/g, " "),
      color: C.hydroBlue,
      icon: "💧",
      plain: "",
      bestFor: "",
    }
  );
}

// ─── SMALL COMPONENTS ─────────────────────────────────────────────────────────
function ShapBar({ entry, maxAbs }) {
  const meta = getFeatureMeta(entry.feature);
  const valueText = formatFeatureValue(entry, meta);
  const pos = entry.shap_value >= 0;
  const norm = Math.min(Math.abs(entry.shap_value) / maxAbs, 1);
  const halfWidth = Math.max(norm * 50, 1);
  const color = pos ? C.rechargeGreen : C.overflowRed;

  return (
    <div style={{ marginBottom: "0.75rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "0.5rem", marginBottom: "0.22rem" }}>
        <span style={{ fontSize: "0.72rem", color: C.graphite, fontWeight: 600, lineHeight: 1.4 }}>
          {meta.label}
          {valueText && (
            <span style={{ color: C.structGrey, fontWeight: 400 }}> · {valueText}</span>
          )}
        </span>
        <span style={{
          fontSize: "0.67rem", fontFamily: "'IBM Plex Mono', monospace", color,
          fontWeight: 700, whiteSpace: "nowrap",
        }}>
          {pos ? "+" : ""}{entry.shap_value.toFixed(1)} m³/yr
        </span>
      </div>
      <div style={{
        position: "relative", background: C.panelGrey, borderRadius: "4px",
        height: "14px", overflow: "hidden",
      }}>
        <div style={{
          position: "absolute", left: "50%", top: 0, bottom: 0,
          width: "1px", background: C.lightBorder, zIndex: 1,
        }} />
        <div style={{
          position: "absolute", top: 0, bottom: 0,
          left: pos ? "50%" : `${50 - halfWidth}%`,
          width: `${halfWidth}%`,
          background: color, opacity: 0.85, borderRadius: pos ? "0 3px 3px 0" : "3px 0 0 3px",
        }} />
      </div>
      {meta.help && (
        <div style={{ fontSize: "0.6rem", color: "#94a3b8", marginTop: "0.2rem", lineHeight: 1.45 }}>
          {meta.help}
        </div>
      )}
    </div>
  );
}

function StructureProbaBar({ label, prob, color, highlight }) {
  return (
    <div style={{ marginBottom: "0.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.68rem", marginBottom: "0.2rem" }}>
        <span style={{ color: highlight ? color : C.structGrey, fontWeight: highlight ? 700 : 400 }}>{label}</span>
        <span style={{
          color: highlight ? color : C.structGrey, fontWeight: highlight ? 700 : 400,
          fontFamily: "'IBM Plex Mono', monospace",
        }}>
          {(prob * 100).toFixed(0)}% likely
        </span>
      </div>
      <div style={{ background: C.panelGrey, borderRadius: "4px", height: "9px", overflow: "hidden" }}>
        <div style={{
          width: `${(prob * 100).toFixed(1)}%`, height: "100%",
          background: color, borderRadius: "4px", opacity: highlight ? 1 : 0.35,
        }} />
      </div>
    </div>
  );
}

function WhyBox({ label, value, sub, color }) {
  return (
    <div style={{
      background: C.panelGrey, border: `1px solid ${C.lightBorder}`,
      borderRadius: "10px", padding: "0.7rem 0.8rem",
    }}>
      <div style={{ fontSize: "0.56rem", color: C.structGrey, letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 700, marginBottom: "0.2rem" }}>
        {label}
      </div>
      <div style={{ fontSize: "0.78rem", fontWeight: 700, color: color || C.graphite, marginBottom: "0.2rem" }}>
        {value}
      </div>
      <div style={{ fontSize: "0.62rem", color: C.structGrey, lineHeight: 1.5 }}>{sub}</div>
    </div>
  );
}

// ─── MAIN PANEL ───────────────────────────────────────────────────────────────
export default function MlPanel({ ml, loading, error, isMobile, district, status }) {
  const [showAllFactors, setShowAllFactors] = useState(false);

  const card = (bg, border, title, body) => (
    <div style={{
      background: bg, border: `1px solid ${border}`, borderRadius: "14px",
      padding: isMobile ? "1rem" : "1.2rem 1.3rem", boxShadow: C.shadowSm,
    }}>
      {title}
      {body}
    </div>
  );

  if (loading && !ml) return (
    <div style={{ background: C.pureWhite, border: `1px solid ${C.lightBorder}`, borderRadius: "14px", padding: "1.75rem", textAlign: "center", boxShadow: C.shadowSm }}>
      <div style={{ fontSize: "0.85rem", color: C.graphite, fontWeight: 600, marginBottom: "0.4rem" }}>
        AI is analysing your site…
      </div>
      <div style={{ fontSize: "0.68rem", color: C.structGrey, marginBottom: "0.7rem" }}>
        Comparing your roof and local conditions with thousands of similar examples.
      </div>
      <div style={{ color: C.hydroBlue, fontSize: "1.2rem", animation: "spin 0.9s linear infinite" }}>◌</div>
    </div>
  );

  if (error && !ml) return (
    <div style={{ background: `${C.soilAmber}0a`, border: `1px dashed ${C.soilAmber}50`, borderRadius: "14px", padding: "1.5rem" }}>
      <div style={{ fontSize: "0.95rem", fontWeight: 700, color: C.soilAmber, marginBottom: "0.4rem" }}>
        {status === "offline" ? "AI service is offline" : "AI analysis isn't available right now"}
      </div>
      <div style={{ fontSize: "0.75rem", color: C.structGrey, lineHeight: 1.7, marginBottom: "0.5rem" }}>
        The standard engineering results in the other tabs are still valid. The AI service could not be reached
        {district ? ` for ${district}` : ""}.
      </div>
      <div style={{ fontSize: "0.65rem", color: "#94a3b8", marginBottom: "0.6rem" }}>
        Please try again in a moment. If you are running the app locally, make sure the ML API is running.
      </div>
      <details style={{ fontSize: "0.62rem", color: C.structGrey }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>Technical details</summary>
        <div style={{ marginTop: "0.35rem", lineHeight: 1.6 }}>
          {error}
          <br />
          Local API command: <code style={{ background: C.panelGrey, padding: "0.1rem 0.35rem", borderRadius: "4px" }}>python -m uvicorn ml.app:app --port 8000</code>
        </div>
      </details>
    </div>
  );

  if (!ml) return (
    <div style={{ background: C.pureWhite, border: `1px solid ${C.lightBorder}`, borderRadius: "14px", padding: "1.5rem", textAlign: "center", color: C.structGrey, fontSize: "0.75rem" }}>
      Complete all 4 steps above to see the AI analysis.
    </div>
  );

  const { ml_prediction, structure, physics, explanation, input = {} } = ml;
  const waterfall = explanation?.volume_waterfall || [];
  const maxAbs = Math.max(...waterfall.map(e => Math.abs(e.shap_value)), 1e-6);

  const mlVol = Number(ml_prediction?.harvest_volume_m3 ?? 0);
  const physicsVol = Number(physics?.harvest_volume_m3 ?? 0);
  const deltaPct = Number(physics?.delta_pct ?? 0);
  const deltaM3 = Number(physics?.delta_ml_vs_physics_m3 ?? 0);
  const litres = Math.round(mlVol * 1000);
  const structInfo = getStructMeta(structure.label);
  const confPct = Math.round((structure.confidence ?? 0) * 100);
  const confWord = confPct >= 80 ? "Very confident" : confPct >= 60 ? "Fairly confident" : "Somewhat uncertain";

  // Annual demand from the same inputs sent to the ML API (population × LPCD × 365)
  const annualDemandM3 = ((Number(input.population) || 0) * (Number(input.lpcd) || 0) * 365) / 1000;
  const coverPct = annualDemandM3 > 0 ? (mlVol / annualDemandM3) * 100 : null;

  const deltaSentence = Math.abs(deltaPct) < 0.5
    ? `This is almost the same as the standard engineering formula (${physicsVol.toFixed(1)} m³/yr).`
    : `This is about ${Math.abs(deltaPct).toFixed(1)}% ${deltaPct > 0 ? "higher" : "lower"} than the standard engineering formula (${physicsVol.toFixed(1)} m³/yr). The AI adjusts for site-specific factors like soil, roof age and rainfall pattern.`;

  const deltaCardSub = Math.abs(deltaPct) < 0.5
    ? "The AI and the standard formula agree closely for your site."
    : deltaPct > 0
      ? `The AI expects about ${Math.abs(deltaM3).toFixed(1)} m³ more per year than the textbook calculation.`
      : `The AI expects about ${Math.abs(deltaM3).toFixed(1)} m³ less per year — it accounts for losses the simple formula misses.`;

  const sortedProbs = Object.entries(structure.probabilities || {}).sort((a, b) => b[1] - a[1]);

  const soilK = Number(input.soil_k_mmhr);
  const soilSub = !Number.isFinite(soilK)
    ? "How quickly your soil absorbs rainwater."
    : soilK < 0.1
      ? "Very slow absorption — water tends to pool or run off."
      : soilK < 0.5
        ? "Slow absorption — the ground takes water in gradually."
        : soilK < 2
          ? "Moderate absorption — the ground can take in a fair amount of water."
          : "Fast absorption — the ground soaks up water quickly.";

  const gwDepth = Number(input.gw_depth_m);
  const gwSub = !Number.isFinite(gwDepth)
    ? "How far below ground the water table sits."
    : gwDepth < 5
      ? "Shallow water table — recharge needs careful design."
      : gwDepth < 15
        ? "A usable depth for groundwater recharge."
        : "Deep water table — recharge may need a deeper structure.";

  const slopePct = Number(input.slope_pct);
  const slopeSub = !Number.isFinite(slopePct)
    ? "How steep the site is."
    : slopePct < 2
      ? "Flat site — water stays put long enough to soak in."
      : slopePct < 5
        ? "Gentle slope — manageable for recharge."
        : slopePct < 10
          ? "Moderate slope — some runoff is likely."
          : "Steep slope — water runs off quickly.";

  const visibleFactors = showAllFactors ? waterfall : waterfall.slice(0, 6);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
      {/* ── Plain-language summary ── */}
      <div style={{
        background: `linear-gradient(135deg, ${C.deepBlue}, ${C.hydroBlue})`,
        borderRadius: "14px", padding: isMobile ? "1.1rem" : "1.4rem 1.5rem",
        color: "#fff", boxShadow: C.shadowMd,
      }}>
        <div style={{
          fontSize: "0.6rem", letterSpacing: "0.12em", textTransform: "uppercase",
          color: "rgba(255,255,255,0.65)", fontWeight: 700, marginBottom: "0.4rem",
        }}>
          AI Analysis · In Plain English
        </div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontSize: isMobile ? "1.45rem" : "1.75rem", fontWeight: 700,
          lineHeight: 1.25, marginBottom: "0.55rem",
        }}>
          You can likely collect about {mlVol.toFixed(1)} m³ of rainwater a year
        </div>
        <div style={{ fontSize: "0.78rem", lineHeight: 1.7, color: "rgba(255,255,255,0.92)" }}>
          <p style={{ margin: "0 0 0.35rem" }}>
            That is about <strong>{litres.toLocaleString("en-IN")} litres</strong> — one cubic metre (m³) equals 1,000 litres.
            {coverPct !== null && (
              coverPct >= 100
                ? " That is more than your estimated yearly water demand."
                : ` That is about ${Math.round(coverPct)}% of your estimated yearly water demand.`
            )}
          </p>
          <p style={{ margin: "0 0 0.35rem" }}>{deltaSentence}</p>
          {Number.isFinite(Number(input.seasonality_index)) && Number.isFinite(Number(input.roof_age_yr)) && (
            <p style={{ margin: "0 0 0.35rem", fontSize: "0.7rem", color: "rgba(255,255,255,0.78)" }}>
              Based on {district ? `${district}'s` : "your local"} monsoon pattern ({Math.round(Number(input.seasonality_index) * 100)}% of rain in the 3 wettest months) and a {Number(input.roof_age_yr).toFixed(0)}-year-old roof.
            </p>
          )}
          <p style={{ margin: 0 }}>
            Best structure for your site: <strong>{structInfo.name}</strong> ({confPct}% confidence).
          </p>
        </div>
      </div>

      {/* ── Volume prediction cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3,1fr)", gap: "0.75rem" }}>
        <MetricCard
          label="AI estimate" icon="🤖" value={mlVol} decimals={1} animated
          unit="m³ per year" color={C.wseViolet} badge="AI"
          sub="Rainwater the AI expects you can collect in a year, after real-world losses."
        />
        <MetricCard
          label="Standard formula" icon="📐" value={physicsVol} decimals={1} animated
          unit="m³ per year" color={C.hydroBlue} badge="IS:15797"
          sub="Textbook calculation from rainfall, roof area and runoff share, minus first-flush."
        />
        <MetricCard
          label="Difference" icon="⚖️"
          value={`${deltaPct > 0 ? "+" : ""}${deltaPct.toFixed(1)}%`}
          unit={`${deltaM3 > 0 ? "+" : ""}${deltaM3.toFixed(1)} m³ per year`}
          color={Math.abs(deltaPct) > 10 ? C.soilAmber : C.rechargeGreen}
          badge="AI vs formula" sub={deltaCardSub}
        />
      </div>

      {/* ── Structure recommendation ── */}
      {card(
        C.pureWhite, C.lightBorder,
        <SecTitle color={C.aquiferTeal} icon="🌊">Recommended Recharge Structure</SecTitle>,
        <>
          <div style={{ fontSize: "0.72rem", color: C.structGrey, lineHeight: 1.65, marginBottom: "0.8rem" }}>
            Based on your soil, groundwater depth and slope, the model compared three options and picked the one that fits best.
          </div>

          <div style={{
            display: "flex", alignItems: "flex-start", gap: "0.8rem", flexWrap: "wrap",
            padding: "0.85rem", borderRadius: "12px",
            background: `${structInfo.color}0d`, border: `1px solid ${structInfo.color}35`,
            marginBottom: "0.85rem",
          }}>
            <div style={{
              fontSize: "1.2rem", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800,
              color: structInfo.color, padding: "0.45rem 0.9rem",
              background: `${structInfo.color}15`, border: `1px solid ${structInfo.color}40`,
              borderRadius: "9px", whiteSpace: "nowrap",
            }}>
              {structInfo.icon} {structInfo.name}
            </div>
            <div style={{ flex: 1, minWidth: "220px" }}>
              <div style={{ fontSize: "0.74rem", color: C.graphite, lineHeight: 1.65, marginBottom: "0.2rem" }}>
                {structInfo.plain}
              </div>
              <div style={{ fontSize: "0.65rem", color: C.structGrey, lineHeight: 1.55 }}>
                {structInfo.bestFor}
              </div>
            </div>
          </div>

          <div style={{ fontSize: "0.68rem", fontWeight: 700, color: C.structGrey, marginBottom: "0.45rem", letterSpacing: "0.04em", textTransform: "uppercase" }}>
            Why this fits your site
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3,1fr)", gap: "0.55rem", marginBottom: "0.9rem" }}>
            <WhyBox
              label="Soil" value={input.soil_type || "—"}
              sub={`${Number.isFinite(soilK) ? `${soilK} mm/hr · ` : ""}${soilSub}`}
              color={C.aquiferTeal}
            />
            <WhyBox
              label="Groundwater"
              value={Number.isFinite(gwDepth) ? `${gwDepth} m below ground` : "—"}
              sub={gwSub} color={C.hydroBlue}
            />
            <WhyBox
              label="Site slope"
              value={Number.isFinite(slopePct) ? `${slopePct}%` : "—"}
              sub={slopeSub} color={C.soilAmber}
            />
          </div>

          <div style={{ fontSize: "0.68rem", fontWeight: 700, color: C.structGrey, marginBottom: "0.35rem", letterSpacing: "0.04em", textTransform: "uppercase" }}>
            How sure is the model?
          </div>
          <div style={{ fontSize: "0.7rem", color: C.structGrey, lineHeight: 1.6, marginBottom: "0.55rem" }}>
            <strong style={{ color: structInfo.color }}>{confWord} · {confPct}%</strong> — this is how strongly the model prefers{" "}
            {structInfo.name} over the other two options.
          </div>
          {sortedProbs.map(([label, prob]) => {
            const info = getStructMeta(label);
            return (
              <StructureProbaBar
                key={label}
                label={info.name}
                prob={prob}
                color={info.color}
                highlight={label === structure.label}
              />
            );
          })}

          {structure.label === "recharge_trench" && (
            <div style={{
              marginTop: "0.55rem", padding: "0.6rem 0.75rem", borderRadius: "8px",
              background: `${C.soilAmber}0d`, border: `1px solid ${C.soilAmber}35`,
              fontSize: "0.66rem", color: C.graphite, lineHeight: 1.6,
            }}>
              <strong style={{ color: C.soilAmber }}>Note:</strong> recharge trenches are uncommon in the training examples,
              so this recommendation is less certain. Treat it as a starting point and confirm with a local engineer.
            </div>
          )}
        </>
      )}

      {/* ── SHAP waterfall ── */}
      {card(
        C.pureWhite, C.lightBorder,
        <SecTitle color={C.wseViolet} icon="🔍">What's driving this estimate?</SecTitle>,
        <>
          <div style={{ fontSize: "0.72rem", color: C.structGrey, lineHeight: 1.65, marginBottom: "0.65rem" }}>
            The AI doesn't just give one number — it shows which factors pushed the estimate up or down.
            Longer bars mean a bigger effect, and values are in cubic metres per year (m³/yr).
          </div>
          <div style={{
            display: "flex", gap: "1rem", flexWrap: "wrap",
            fontSize: "0.65rem", color: C.structGrey, marginBottom: "0.75rem",
          }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ width: "10px", height: "10px", borderRadius: "3px", background: C.rechargeGreen, display: "inline-block" }} />
              Pushes estimate up
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ width: "10px", height: "10px", borderRadius: "3px", background: C.overflowRed, display: "inline-block" }} />
              Pulls estimate down
            </span>
          </div>
          {waterfall.length === 0 ? (
            <div style={{ fontSize: "0.7rem", color: C.structGrey }}>No explanation details were returned for this prediction.</div>
          ) : (
            <>
              {visibleFactors.map((e, i) => (
                <ShapBar key={`${e.feature}-${i}`} entry={e} maxAbs={maxAbs} />
              ))}
              {waterfall.length > 6 && (
                <button
                  onClick={() => setShowAllFactors(s => !s)}
                  style={{
                    marginTop: "0.15rem", padding: "0.45rem 0.75rem",
                    background: C.hydroBluePale, border: `1px solid ${C.hydroBlue}30`,
                    borderRadius: "8px", color: C.hydroBlue, fontSize: "0.68rem",
                    fontWeight: 700, cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace",
                  }}
                >
                  {showAllFactors ? "Show fewer factors" : `Show all ${waterfall.length} factors`}
                </button>
              )}
              <div style={{ fontSize: "0.62rem", color: "#94a3b8", marginTop: "0.55rem", lineHeight: 1.6 }}>
                The biggest bar is usually the standard formula estimate — it reflects your roof size and rainfall.
                The remaining bars show what the AI adds or subtracts for local conditions the simple formula doesn't capture.
              </div>
            </>
          )}
        </>
      )}

      {/* ── Model reliability ── */}
      {card(
        C.panelGrey, C.lightBorder,
        <SecTitle color={C.structGrey} icon="📚">How reliable is this?</SecTitle>,
        <>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3,1fr)", gap: "0.65rem", marginBottom: "0.75rem" }}>
            {[
              { big: "6,528", label: "example buildings used for training", sub: "Across 49 rainfall stations in India (2005–2021)" },
              { big: "2.9 m³", label: "typical error in the yearly estimate", sub: "About 2,900 litres — 83% closer than the standard formula" },
              { big: "95%", label: "accuracy when choosing a structure", sub: "Matches the expected best option in about 19 out of 20 cases" },
            ].map(({ big, label, sub }) => (
              <div key={label} style={{
                background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
                borderRadius: "10px", padding: "0.75rem 0.85rem",
              }}>
                <div style={{
                  fontFamily: "'Barlow Condensed', sans-serif", fontSize: "1.35rem",
                  fontWeight: 700, color: C.hydroBlue, lineHeight: 1.1,
                }}>{big}</div>
                <div style={{ fontSize: "0.68rem", color: C.graphite, fontWeight: 600, marginTop: "0.15rem", lineHeight: 1.4 }}>{label}</div>
                <div style={{ fontSize: "0.6rem", color: C.structGrey, marginTop: "0.2rem", lineHeight: 1.45 }}>{sub}</div>
              </div>
            ))}
          </div>
          <details>
            <summary style={{ cursor: "pointer", fontSize: "0.68rem", color: C.structGrey, fontWeight: 700 }}>
              Technical details for engineers / reviewers
            </summary>
            <div style={{ fontSize: "0.64rem", color: C.structGrey, lineHeight: 1.8, marginTop: "0.5rem" }}>
              Volume model: RandomForestRegressor (100 trees, min_samples_leaf=5) using the IS:15797 physics
              estimate as an input feature — test R² 0.995, MAE 2.9 m³ (fixed-C physics: R² 0.874, MAE 17.2 m³).
              Structure model: RandomForestClassifier — accuracy 95.0%, F1-macro 0.760. Recharge trench is a rare
              class (2.3% of training data), so its recommendation is advisory. Explanations use exact TreeSHAP
              values (m³/yr) from the volume model. Trained on 6,528 building × station-year rows.
            </div>
          </details>
          <div style={{ fontSize: "0.62rem", color: "#94a3b8", marginTop: "0.7rem", lineHeight: 1.6 }}>
            These are planning estimates. For construction, have the final design checked by a qualified civil engineer.
          </div>
        </>
      )}
    </div>
  );
}
