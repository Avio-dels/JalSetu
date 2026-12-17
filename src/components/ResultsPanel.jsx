import { memo, useState, lazy, Suspense } from "react";
import { C } from "../constants";
import { MetricCard, SecTitle, DesignRow, ScoreMeter } from "./ui";
import MlPanel from "./MlPanel";

// Charts pull in recharts — load them only when the tab is opened.
const MonthlyCharts = lazy(() => import("./MonthlyCharts"));

const ResultsPanel = memo(function ResultsPanel({ isMobile, derived }) {
  const [activeTab, setActiveTab] = useState("overview");
  const { annualRunoff, annualDemand, dailyDemand, lpcd, firstFlushPct, wse, reliability,
    nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
    roofBlocks, weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
    rScore, rRec, priorityColor, supplyRatio, dryMos, district, rainNum, slopeNum,
    soilType, popNum, buildingType,
    seasonalityIdx, roofAgeYr,
    mlResult, mlLoading, mlError, mlStatus } = derived;

  const tabs = [
    { id:"overview",    label:"Overview" },
    { id:"charts",      label:"Charts" },
    { id:"design",      label:"Design" },
    { id:"recharge",    label:"Recharge" },
    { id:"ml",          label:"ML Analysis" },
    { id:"summary",     label:"Summary" },
    { id:"references",  label:"References" },
  ];

  return (
    <div style={{ padding: isMobile ? "1rem" : "1.5rem", background: C.mistWhite }}>
      {/* Tab bar */}
      <div style={{
        display: "flex", background: C.pureWhite, borderRadius: "12px",
        border: `1px solid ${C.lightBorder}`, padding: "4px", marginBottom: "1.25rem",
        gap: "3px", overflowX: "auto", WebkitOverflowScrolling: "touch",
        boxShadow: C.shadowSm,
      }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
            flex: "1 1 auto", minWidth: isMobile ? "70px" : "auto",
            padding: isMobile ? "0.45rem 0.5rem" : "0.5rem 0.65rem",
            border: "none", borderRadius: "9px",
            background: activeTab === t.id ? C.hydroBlue : "transparent",
            color: activeTab === t.id ? "#fff" : C.structGrey,
            fontFamily: "'IBM Plex Mono', monospace",
            fontSize: isMobile ? "0.63rem" : "0.72rem",
            fontWeight: activeTab === t.id ? 700 : 500,
            cursor: "pointer", whiteSpace: "nowrap",
            transition: "all 0.2s ease",
            boxShadow: activeTab === t.id ? "0 2px 6px rgba(15,76,129,0.15)" : "none",
          }}>{t.label}</button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === "overview" && (
        <>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"0.85rem" }}>
            <MetricCard label="Annual Runoff"    icon="💧" value={annualRunoff} decimals={0} animated unit="m³ / year" color={C.hydroBlue}   sub={`${(annualRunoff*1000).toFixed(0)} L · FF=${firstFlushPct}%`}/>
            <MetricCard label="Annual Demand"    icon="🏠" value={annualDemand}  decimals={0} animated unit="m³ / year" color={C.soilAmber}   sub={`${(dailyDemand*1000).toFixed(0)} L/day · ${lpcd} lpcd`}/>
            <MetricCard label="WSE"              icon="📊" value={wse} decimals={1} animated suffix="%" unit="Water Saving Eff." color={wse>=60?C.rechargeGreen:wse>=35?C.soilAmber:C.overflowRed} sub={`Reliability: ${reliability}%`} />
            <MetricCard label="Non-Potable Cover" icon="🚿" value={parseFloat(nonPotableWse)} decimals={1} animated suffix="%" unit="of non-potable demand" color={C.wseViolet} sub={`${(nonPotablePct*100).toFixed(0)}% of demand non-potable`} />
          </div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"1rem" }}>
            <MetricCard label="Recommended Tank" icon="🛢️" value={`${tankSize} m³`}        unit="capacity" color={C.monsoonBlue} sub={`Ratio: ${tankSizeRatio}m³ · Dry-pd: ${tankSizeDryPd}m³`} />
            <MetricCard label="Catchment Area"   icon="🏗️" value={`${totalArea.toFixed(0)} m²`} unit={`${roofBlocks.length} block(s)`} color={C.aquiferTeal} sub={`Weighted C = ${weightedC.toFixed(3)}`} />
            <MetricCard label="Downpipe Dia"     icon="🔧" value={`${dp.pipeDia}mm`}        unit="PVC downpipe" color={C.structGrey} sub={`Peak Q = ${(dp.peakFlow*1000).toFixed(2)} L/s`} />
            <MetricCard label="GW Depth"         icon="⛏️" value={`${gwDepth}m`}            unit="below ground level" color={rechargeColor} sub={`${gwInfo.aquifer} · ${gwInfo.recharge}`} />
          </div>
          <div style={{
            background: C.pureWhite, border: `1px solid ${C.lightBorder}`, borderRadius: "14px",
            padding: isMobile ? "0.85rem" : "1.25rem", boxShadow: C.shadowSm, overflow: "hidden",
          }}>
            <SecTitle color={C.hydroBlue} icon="🛢️">Tank Sizing — Dual Method Comparison</SecTitle>
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap: isMobile ? "0.65rem" : "0.85rem" }}>
              {[
                { label: "Ratio Method", value: `${tankSizeRatio} m³`, sub: `Supply ratio: ${supplyRatio.toFixed(2)}`, color: C.monsoonBlue },
                { label: "Dry-Period Method", value: `${tankSizeDryPd} m³`, sub: `${dryMos} dry months · V=t·n·q·0.4`, color: C.aquiferTeal },
                { label: "✓ Recommended (Max)", value: `${tankSize} m³`, sub: "Conservative — takes larger of both", color: C.rechargeGreen, h: true },
              ].map(({ label, value, sub, color, h }) => (
                <div key={label} style={{
                  background: h ? `linear-gradient(135deg, ${color}10, ${color}05)` : `${color}06`,
                  border: `${h ? 2 : 1}px solid ${color}${h ? "40" : "18"}`,
                  borderRadius: "12px", padding: isMobile ? "0.8rem" : "1rem",
                  transition: "all 0.2s ease",
                  boxShadow: h ? `0 4px 12px ${color}15` : "none",
                }}>
                  <div style={{
                    fontSize: isMobile ? "0.55rem" : "0.62rem", color: h ? color : C.structGrey,
                    textTransform: "uppercase", letterSpacing: "0.08em",
                    marginBottom: "0.35rem", fontWeight: h ? 700 : 600,
                  }}>{label}</div>
                  <div style={{
                    fontSize: isMobile ? "1.3rem" : "1.7rem", fontFamily: "'Barlow Condensed', sans-serif",
                    fontWeight: 700, color, lineHeight: 1,
                  }}>{value}</div>
                  <div style={{ fontSize: isMobile ? "0.58rem" : "0.65rem", color: C.structGrey, marginTop: "0.3rem" }}>{sub}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Charts */}
      {activeTab === "charts" && (
        <Suspense fallback={
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"14px", padding:"2rem", textAlign:"center", color:C.structGrey, fontSize:"0.75rem", boxShadow:C.shadowSm }}>
            Loading charts…
          </div>
        }>
          <MonthlyCharts monthlyRunoff={monthlyRunoff} waterBalance={waterBalance} isMobile={isMobile} />
        </Suspense>
      )}

      {/* Design */}
      {activeTab === "design" && (
        <>
          <SecTitle color={C.hydroBlue} icon="📐">Site-Specific Design Parameters · IS:15797:2008</SecTitle>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap: isMobile ? "0.75rem" : "1rem", marginBottom: isMobile ? "0.75rem" : "1rem" }}>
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
              <div key={title} style={{
                border: `1px solid ${C.lightBorder}`, borderRadius: "14px",
                overflow: "hidden", boxShadow: C.shadowSm,
                transition: "all 0.2s ease",
              }}>
                <div style={{ background: bg, padding: "0.75rem 1rem" }}>
                  <div style={{
                    fontSize: "0.58rem", color: "rgba(255,255,255,0.6)",
                    letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600,
                  }}>{sub}</div>
                  <div style={{
                    fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700,
                    fontSize: "1.1rem", color: "#fff", marginTop: "0.1rem",
                  }}>{title}</div>
                </div>
                <div style={{ background: C.panelGrey }}>
                  {rows.map(([l, v, n]) => <DesignRow key={l} label={l} value={v} note={n} />)}
                </div>
              </div>
            ))}
          </div>
          <div style={{
            background: `linear-gradient(135deg, ${C.hydroBlue}06, ${C.aquiferTeal}04)`,
            border: `1px dashed ${C.hydroBlue}20`, borderRadius: "14px",
            padding: "1rem 1.25rem",
          }}>
            <SecTitle color={C.aquiferTeal}>Engine Equations</SecTitle>
            <div style={{
              display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
              gap: "0.5rem 2rem", fontSize: "0.75rem", color: C.graphite,
              lineHeight: 2.2, fontFamily: "'IBM Plex Mono', monospace",
            }}>
              {["Q = P × A × C × (1−FF) / 1000", "S_t = min(max(S_(t-1)+Q_t−D_t,0),Cap)", "WSE = Σmet / Σdemand × 100", "V_dry = t × n × q × 0.4", "Q_peak = C × I × A / 36", "Manning: V = (1/n) × R^(2/3) × S^(1/2)"].map(eq => (
                <div key={eq} style={{ padding: "0.2rem 0", borderBottom: `1px solid ${C.lightBorder}40` }}>{eq}</div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Recharge */}
      {activeTab === "recharge" && (
        <>
          <div style={{
            background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
            borderRadius: "14px", padding: isMobile ? "0.85rem" : "1.5rem", marginBottom: isMobile ? "0.75rem" : "1rem", boxShadow: C.shadowSm,
          }}>
            <SecTitle>Recharge System Recommendation · CGWB</SecTitle>
            <div style={{ display: "flex", alignItems: "flex-start", gap: isMobile ? "1rem" : "1.8rem", flexWrap: "wrap" }}>
              <ScoreMeter score={rScore} />
              <div style={{ flex: 1, minWidth: "220px", borderLeft: `2px solid ${C.lightBorder}`, paddingLeft: "1.5rem" }}>
                <div style={{
                  fontSize: "0.62rem", color: C.structGrey, letterSpacing: "0.1em",
                  textTransform: "uppercase", marginBottom: "0.3rem", fontWeight: 600,
                }}>Recommended Structure</div>
                <div style={{
                  fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700,
                  fontSize: "1.5rem", color: C.hydroBlue, marginBottom: "0.4rem",
                }}>{rRec.type}</div>
                <div style={{ fontSize: "0.75rem", color: C.structGrey, lineHeight: 1.6, marginBottom: "0.4rem" }}>{rRec.reason}</div>
                <div style={{
                  fontSize: "0.7rem", color: "#94a3b8", fontFamily: "'IBM Plex Mono', monospace",
                  marginBottom: "0.6rem",
                }}>{rRec.dim}</div>
                <div style={{
                  display: "inline-flex", alignItems: "center", gap: "0.4rem",
                  padding: "0.3rem 0.75rem", borderRadius: "100px",
                  background: `${priorityColor}10`, border: `1px solid ${priorityColor}25`,
                }}>
                  <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: priorityColor }} />
                  <span style={{ fontSize: "0.63rem", color: priorityColor, fontWeight: 700, letterSpacing: "0.08em" }}>{rRec.priority} PRIORITY</span>
                </div>
              </div>
            </div>
          </div>
          <div style={{
            background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
            borderRadius: "14px", padding: "1.25rem", boxShadow: C.shadowSm,
          }}>
            <SecTitle>CGWB Recharge Decision Matrix</SecTitle>
            {[["GW Depth < 5m", "Recharge Shaft", C.monsoonBlue], ["Clay / k < 0.1", "Storage Only", C.overflowRed], ["Slope > 10%", "Recharge Trench", C.soilAmber], ["Score ≥ 70", "Pit + Storage", C.rechargeGreen], ["Score 40–70", "Recharge Pit", C.aquiferTeal], ["Score < 40", "Storage Tank Only", C.structGrey]].map(([cond, res, col]) => (
              <div key={cond} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "0.6rem 0", borderBottom: `1px solid ${C.lightBorder}`,
              }}>
                <span style={{ fontSize: "0.75rem", color: C.structGrey }}>{cond}</span>
                <span style={{ fontSize: "0.75rem", color: col, fontWeight: 700 }}>→ {res}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ML Analysis */}
      {activeTab === "ml" && (
        <MlPanel ml={mlResult} loading={mlLoading} error={mlError} isMobile={isMobile} district={district} status={mlStatus} />
      )}

      {/* Summary */}
      {activeTab === "summary" && (
        <div style={{
          background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
          borderRadius: "14px", overflow: "hidden", boxShadow: C.shadowSm,
        }}>
          <div style={{
            padding: "1rem 1.25rem", borderBottom: `1px solid ${C.lightBorder}`,
            background: `linear-gradient(135deg, ${C.hydroBlue}08, ${C.aquiferTeal}05)`,
          }}>
            <SecTitle color={C.hydroBlue}>Complete Assessment Summary</SecTitle>
          </div>
          {[
            ["District", district], ["Annual Rainfall", `${rainNum} mm`], ["Ground Slope", `${slopeNum}%`],
            ["Total Roof Area", `${totalArea.toFixed(0)} m²`], ["Roof Blocks", roofBlocks.length],
            ["Weighted Coeff C", weightedC.toFixed(3)], ["First-Flush Loss", `${firstFlushPct}%`],
            ["Annual Runoff", `${annualRunoff.toFixed(1)} m³/yr`], ["Building Type", buildingType],
            ["Population", popNum], ["LPCD", `${lpcd} L/day/person`],
            ["Daily Demand", `${(dailyDemand * 1000).toFixed(0)} L/day`],
            ["Annual Demand", `${annualDemand.toFixed(1)} m³/yr`], ["Supply Ratio", supplyRatio.toFixed(3)],
            ["Tank (Ratio)", `${tankSizeRatio} m³`], ["Tank (Dry-Period)", `${tankSizeDryPd} m³`],
            ["Recommended Tank", `${tankSize} m³`], ["Tank Dims", `${dp.tankL}×${dp.tankB}×${dp.tankD}m`],
            ["First-Flush Vol", `${dp.firstFlushVol} L`], ["Filter Bed", `${dp.filterArea}m² · ∅${dp.filterDia}m`],
            ["Downpipe", `${dp.pipeDia}mm PVC`], ["Peak Flow", `${(dp.peakFlow * 1000).toFixed(2)} L/s`],
            ["WSE", `${wse}%`], ["Reliability", `${reliability}%`], ["Non-Potable Cover", `${nonPotableWse}%`],
            ["Soil Type", soilType], ["GW Depth", `${gwDepth}m BGL`],
            ["Roof Age", `${roofAgeYr} years`],
            ["Monsoon Concentration", `${Math.round((seasonalityIdx ?? 0.71) * 100)}% in 3 wettest months`],
            ["Recharge Score", `${rScore}/100`], ["Recharge System", rRec.type], ["Dry Months", `${dryMos} months`],
          ].map(([k, v], i) => (
            <div key={k} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: isMobile ? "0.5rem 0.85rem" : "0.55rem 1.25rem", borderBottom: `1px solid ${C.lightBorder}`,
              background: i % 2 === 0 ? C.pureWhite : C.panelGrey, gap: "0.75rem",
            }}>
              <span style={{ fontSize: isMobile ? "0.68rem" : "0.75rem", color: C.structGrey, flexShrink: 0 }}>{k}</span>
              <span style={{
                fontSize: isMobile ? "0.68rem" : "0.75rem", color: C.graphite, fontWeight: 600,
                textAlign: "right", fontFamily: "'IBM Plex Mono', monospace",
              }}>{v}</span>
            </div>
          ))}
          {/* Copy / Export buttons */}
          <div style={{
            display: "flex", gap: isMobile ? "0.4rem" : "0.6rem", padding: isMobile ? "0.75rem 0.85rem" : "0.85rem 1.25rem",
            borderBottom: `1px solid ${C.lightBorder}`,
          }}>
            <button
              onClick={() => {
                const rows = [
                  ["District", district], ["Annual Rainfall", `${rainNum} mm`], ["Ground Slope", `${slopeNum}%`],
                  ["Total Roof Area", `${totalArea.toFixed(0)} m²`], ["Roof Blocks", roofBlocks.length],
                  ["Weighted Coeff C", weightedC.toFixed(3)], ["First-Flush Loss", `${firstFlushPct}%`],
                  ["Annual Runoff", `${annualRunoff.toFixed(1)} m³/yr`], ["Building Type", buildingType],
                  ["Population", popNum], ["LPCD", `${lpcd} L/day/person`],
                  ["Daily Demand", `${(dailyDemand * 1000).toFixed(0)} L/day`],
                  ["Annual Demand", `${annualDemand.toFixed(1)} m³/yr`], ["Supply Ratio", supplyRatio.toFixed(3)],
                  ["Tank (Ratio)", `${tankSizeRatio} m³`], ["Tank (Dry-Period)", `${tankSizeDryPd} m³`],
                  ["Recommended Tank", `${tankSize} m³`], ["Tank Dims", `${dp.tankL}×${dp.tankB}×${dp.tankD}m`],
                  ["First-Flush Vol", `${dp.firstFlushVol} L`], ["Filter Bed", `${dp.filterArea}m² · ∅${dp.filterDia}m`],
                  ["Downpipe", `${dp.pipeDia}mm PVC`], ["Peak Flow", `${(dp.peakFlow * 1000).toFixed(2)} L/s`],
                  ["WSE", `${wse}%`], ["Reliability", `${reliability}%`], ["Non-Potable Cover", `${nonPotableWse}%`],
                  ["Soil Type", soilType], ["GW Depth", `${gwDepth}m BGL`],
                  ["Roof Age", `${roofAgeYr} years`],
                  ["Monsoon Concentration", `${Math.round((seasonalityIdx ?? 0.71) * 100)}% in 3 wettest months`],
                  ["Recharge Score", `${rScore}/100`], ["Recharge System", rRec.type],
                ];
                const text = `JalSetu — Rooftop RWH Assessment\n${"─".repeat(40)}\n${rows.map(([k, v]) => `${k.padEnd(22)} ${v}`).join("\n")}`;
                navigator.clipboard.writeText(text).then(() => alert("Summary copied to clipboard!"));
              }}
              style={{
                flex: 1, padding: "0.55rem", background: C.hydroBluePale, border: `1px solid ${C.hydroBlue}30`,
                borderRadius: "8px", color: C.hydroBlue, fontSize: "0.72rem", fontWeight: 700,
                cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace",
                display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem",
              }}
            >📋 Copy Summary</button>
            <button
              onClick={() => {
                const data = {
                  app: "JalSetu v6", generatedAt: new Date().toISOString(),
                  site: { district, rainfall: rainNum, slope: slopeNum, firstFlushPct, dryMonths: dryMos, gwDepth, soilType, roofAgeYr, seasonalityIdx },
                  catchment: { totalArea, weightedC, roofBlocks, annualRunoff },
                  demand: { buildingType, population: popNum, lpcd, dailyDemand, annualDemand, supplyRatio },
                  tank: { tankSize, tankSizeRatio, tankSizeDryPd, dims: { L: dp.tankL, B: dp.tankB, D: dp.tankD } },
                  performance: { wse, reliability, nonPotableWse },
                  recharge: { score: rScore, system: rRec.type, priority: rRec.priority },
                };
                const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a"); a.href = url; a.download = `jalsetu-report-${district.toLowerCase()}.json`;
                a.click(); URL.revokeObjectURL(url);
              }}
              style={{
                flex: 1, padding: "0.55rem", background: C.rechargeGreenPale, border: `1px solid ${C.rechargeGreen}30`,
                borderRadius: "8px", color: C.rechargeGreen, fontSize: "0.72rem", fontWeight: 700,
                cursor: "pointer", fontFamily: "'IBM Plex Mono', monospace",
                display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem",
              }}
            >📥 Export JSON</button>
          </div>
          <div style={{
            padding: "0.9rem 1.25rem", background: `linear-gradient(135deg, ${C.hydroBlue}06, ${C.aquiferTeal}04)`,
            fontSize: "0.7rem", color: C.structGrey, lineHeight: 1.8,
          }}>
            <strong style={{ color: C.hydroBlue }}>Standards: </strong>IS:15797:2008 · IS:1172 · IS:3370 · CGWB Guidelines &nbsp;·&nbsp;
            <span style={{ color: C.aquiferTeal, cursor: "pointer", fontWeight: 600 }} onClick={() => setActiveTab("references")}>View full references →</span>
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
});

export default ResultsPanel;
