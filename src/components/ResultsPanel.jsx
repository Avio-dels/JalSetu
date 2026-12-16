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
    mlResult, mlLoading, mlError } = derived;

  const tabs = [
    { id:"overview",    label:"Your Results" },
    { id:"charts",      label:"Monthly Details" },
    { id:"design",      label:"System Design" },
    { id:"recharge",    label:"Groundwater" },
    { id:"ml",          label:"ML Analysis" },
    { id:"summary",     label:"Report" },
    { id:"references",  label:"Sources" },
  ];

  return (
    <div style={{ padding: isMobile ? "1rem" : "1.5rem", background:C.mistWhite }}>
      {/* Tab bar */}
      <div style={{ display:"flex", background:C.pureWhite, borderRadius:"10px", border:`1px solid ${C.lightBorder}`, padding:"3px", marginBottom:"1.1rem", gap:"2px", overflowX:"auto", WebkitOverflowScrolling:"touch", scrollbarWidth:"none" }}>
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id)} style={{
            flex:"1 1 auto", minWidth: isMobile ? "72px" : "auto", padding: isMobile ? "0.4rem 0.45rem" : "0.45rem 0.6rem", border:"none", borderRadius:"7px",
            background: activeTab === t.id ? C.hydroBlue : "none",
            color: activeTab === t.id ? "#fff" : C.structGrey,
            fontFamily:"'IBM Plex Mono', monospace", fontSize: isMobile ? "0.62rem" : "0.7rem",
            fontWeight: activeTab === t.id ? 700 : 400,
            cursor:"pointer", whiteSpace:"nowrap", transition:"all 0.15s",
          }}>{t.label}</button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === "overview" && (
        <>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"0.85rem" }}>
            <MetricCard label="Rainwater Collected"    icon="💧" value={annualRunoff.toFixed(0)} unit="m³ / year" color={C.hydroBlue}   sub={`${(annualRunoff*1000).toFixed(0)} litres from your roof`} />
            <MetricCard label="Water You Need"    icon="🏠" value={annualDemand.toFixed(0)}  unit="m³ / year" color={C.soilAmber}   sub={`${(dailyDemand*1000).toFixed(0)} litres/day for ${Math.round(popNum)} people`} />
            <MetricCard label="Water Savings"              icon="📊" value={`${wse}%`}                unit="of your water need covered by rain" color={wse>=60?C.rechargeGreen:wse>=35?C.soilAmber:C.overflowRed} sub={`${reliability}% of days fully covered`} />
            <MetricCard label="Non-Drinking Water" icon="🚿" value={`${nonPotableWse}%`}    unit="toilets & washing covered" color={C.wseViolet} sub={`${(nonPotablePct*100).toFixed(0)}% of demand is non-drinking`} />
          </div>
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4,1fr)", gap:"0.75rem", marginBottom:"1rem" }}>
            <MetricCard label="Tank Size" icon="🛢️" value={`${tankSize} m³`}        unit={`${(tankSize*1000).toFixed(0)} litres capacity`} color={C.monsoonBlue} sub={`Ratio method: ${tankSizeRatio}m³ · Dry period: ${tankSizeDryPd}m³`} />
            <MetricCard label="Roof Area"   icon="📐" value={`${totalArea.toFixed(0)} m²`} unit={`${roofBlocks.length} section(s)`} color={C.aquiferTeal} sub={`Efficiency: ${(weightedC*100).toFixed(0)}%`} />
            <MetricCard label="Drainpipe"     icon="🔧" value={`${dp.pipeDia}mm`}        unit="recommended pipe size" color={C.structGrey} sub={`Max flow: ${(dp.peakFlow*1000).toFixed(2)} litres/sec`} />
            <MetricCard label="Water Table"         icon="🌍" value={`${gwDepth}m`}            unit="below ground" color={rechargeColor} sub={`${gwInfo.aquifer} rock · ${gwInfo.recharge} recharge`} />
          </div>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle color={C.hydroBlue} icon="🛢️">Tank Sizing — Dual Method Comparison</SecTitle>
            <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:"0.75rem" }}>
              {[
                { label:"Ratio Method",        value:`${tankSizeRatio} m³`, sub:`Supply ratio: ${supplyRatio.toFixed(2)}`, color:C.monsoonBlue },
                { label:"Dry-Period Method",   value:`${tankSizeDryPd} m³`, sub:`${dryMos} dry months · V=t·n·q·0.4`,     color:C.aquiferTeal },
                { label:"✓ Recommended (Max)", value:`${tankSize} m³`,      sub:"Conservative — takes larger of both",                   color:C.rechargeGreen, h:true },
              ].map(({ label, value, sub, color, h }) => (
                <div key={label} style={{ background:`${color}08`, border:`${h?2:1}px solid ${color}${h?"50":"20"}`, borderRadius:"9px", padding:"0.9rem" }}>
                  <div style={{ fontSize:"0.63rem", color:h?color:C.structGrey, textTransform:"uppercase", letterSpacing:"0.07em", marginBottom:"0.3rem", fontWeight:h?700:400 }}>{label}</div>
                  <div style={{ fontSize:"1.6rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color }}>{value}</div>
                  <div style={{ fontSize:"0.65rem", color:C.structGrey, marginTop:"0.2rem" }}>{sub}</div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Charts */}
      {activeTab === "charts" && (
        <Suspense fallback={
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"2rem", textAlign:"center", color:C.structGrey, fontSize:"0.75rem" }}>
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
          <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr 1fr", gap:"0.85rem", marginBottom:"0.85rem" }}>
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
              <div key={title} style={{ border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
                <div style={{ background:bg, padding:"0.65rem 0.9rem" }}>
                  <div style={{ fontSize:"0.6rem", color:"rgba(255,255,255,0.65)", letterSpacing:"0.1em", textTransform:"uppercase" }}>{sub}</div>
                  <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.05rem", color:"#fff" }}>{title}</div>
                </div>
                <div style={{ background:C.panelGrey }}>
                  {rows.map(([l, v, n]) => <DesignRow key={l} label={l} value={v} note={n} />)}
                </div>
              </div>
            ))}
          </div>
          <div style={{ background:`${C.hydroBlue}07`, border:`1px dashed ${C.hydroBlue}28`, borderRadius:"9px", padding:"0.9rem 1.1rem" }}>
            <SecTitle color={C.aquiferTeal}>Engine Equations</SecTitle>
            <div style={{ display:"grid", gridTemplateColumns: isMobile?"1fr":"1fr 1fr", gap:"0.4rem 2rem", fontSize:"0.73rem", color:C.graphite, lineHeight:2, fontFamily:"'IBM Plex Mono', monospace" }}>
              {["Q = P × A × C × (1−FF) / 1000","S_t = min(max(S_(t-1)+Q_t−D_t,0),Cap)","WSE = Σmet / Σdemand × 100","V_dry = t × n × q × 0.4","Q_peak = C × I × A / 36","Manning: V = (1/n) × R^(2/3) × S^(1/2)"].map(eq => <div key={eq}>{eq}</div>)}
            </div>
          </div>
        </>
      )}

      {/* Recharge */}
      {activeTab === "recharge" && (
        <>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.2rem", marginBottom:"0.85rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle>Recharge System Recommendation · CGWB</SecTitle>
            <div style={{ display:"flex", alignItems:"flex-start", gap:"1.5rem", flexWrap:"wrap" }}>
              <ScoreMeter score={rScore} />
              <div style={{ flex:1, minWidth:"200px", borderLeft:`2px solid ${C.lightBorder}`, paddingLeft:"1.3rem" }}>
                <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase", marginBottom:"0.25rem" }}>Recommended Structure</div>
                <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, fontSize:"1.35rem", color:C.hydroBlue, marginBottom:"0.3rem" }}>{rRec.type}</div>
                <div style={{ fontSize:"0.73rem", color:C.structGrey, lineHeight:1.6, marginBottom:"0.3rem" }}>{rRec.reason}</div>
                <div style={{ fontSize:"0.68rem", color:"#94a3b8", fontFamily:"'IBM Plex Mono', monospace", marginBottom:"0.5rem" }}>{rRec.dim}</div>
                <div style={{ display:"inline-flex", alignItems:"center", gap:"0.4rem", padding:"0.25rem 0.65rem", borderRadius:"100px", background:`${priorityColor}12`, border:`1px solid ${priorityColor}28` }}>
                  <div style={{ width:"6px", height:"6px", borderRadius:"50%", background:priorityColor }} />
                  <span style={{ fontSize:"0.62rem", color:priorityColor, fontWeight:700, letterSpacing:"0.07em" }}>{rRec.priority} PRIORITY</span>
                </div>
              </div>
            </div>
          </div>
          <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
            <SecTitle>CGWB Recharge Decision Matrix</SecTitle>
            {[["GW Depth < 5m","Recharge Shaft",C.monsoonBlue],["Clay / k < 0.1","Storage Only",C.overflowRed],["Slope > 10%","Recharge Trench",C.soilAmber],["Score ≥ 70","Pit + Storage",C.rechargeGreen],["Score 40–70","Recharge Pit",C.aquiferTeal],["Score < 40","Storage Tank Only",C.structGrey]].map(([cond, res, col]) => (
              <div key={cond} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0.55rem 0", borderBottom:`1px solid ${C.lightBorder}` }}>
                <span style={{ fontSize:"0.73rem", color:C.structGrey }}>{cond}</span>
                <span style={{ fontSize:"0.73rem", color:col, fontWeight:700 }}>→ {res}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {/* ML Analysis */}
      {activeTab === "ml" && (
        <MlPanel ml={mlResult} loading={mlLoading} error={mlError} isMobile={isMobile} />
      )}

      {/* Summary */}
      {activeTab === "summary" && (
        <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
          <div style={{ padding:"0.85rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, background:C.panelGrey }}>
            <SecTitle color={C.hydroBlue}>Your Complete Assessment</SecTitle>
          </div>
          {[
            ["Location",district],["Average Rainfall",`${rainNum} mm/year`],["Land Slope",`${slopeNum}%`],
            ["Total Roof Area",`${totalArea.toFixed(0)} m²`],["Roof Sections",roofBlocks.length],
            ["Roof Efficiency",`${(weightedC*100).toFixed(0)}%`],["First Rain Washoff",`${firstFlushPct}%`],
            ["Rainwater Collected",`${annualRunoff.toFixed(1)} m³/year`],["Building Type",buildingType],
            ["Number of People",popNum],["Water Per Person",`${lpcd} litres/day`],
            ["Daily Water Need",`${(dailyDemand*1000).toFixed(0)} litres/day`],
            ["Annual Water Need",`${annualDemand.toFixed(1)} m³/year`],["Rain Coverage",supplyRatio >= 1 ? "100% (fully covered)" : `${(supplyRatio*100).toFixed(0)}%`],
            ["Tank Size (Ratio)",`${tankSizeRatio} m³`],["Tank Size (Dry Period)",`${tankSizeDryPd} m³`],
            ["Recommended Tank",`${tankSize} m³ (${(tankSize*1000).toFixed(0)} litres)`],["Tank Dimensions",`${dp.tankL}×${dp.tankB}×${dp.tankD}m`],
            ["First Rain Collection",`${dp.firstFlushVol} litres`],["Filter Size",`${dp.filterArea}m² area · ${dp.filterDia}m diameter`],
            ["Drainpipe",`${dp.pipeDia}mm PVC`],["Max Water Flow",`${(dp.peakFlow*1000).toFixed(2)} litres/sec`],
            ["Water Savings",`${wse}%`],["Days Fully Covered",`${reliability}%`],["Non-Drinking Coverage",`${nonPotableWse}%`],
            ["Soil Type",soilType],["Water Table",`${gwDepth}m below ground`],
            ["Recharge Score",`${rScore}/100`],["Recharge System",rRec.type],["Dry Months",`${dryMos} months`],
          ].map(([k,v], i) => (
            <div key={k} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"0.5rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}`, background: i%2===0 ? C.pureWhite : C.panelGrey, gap:"1rem" }}>
              <span style={{ fontSize:"0.73rem", color:C.structGrey, flexShrink:0 }}>{k}</span>
              <span style={{ fontSize:"0.73rem", color:C.graphite, fontWeight:600, textAlign:"right" }}>{v}</span>
            </div>
          ))}
          <div style={{ padding:"0.85rem 1.1rem", background:`${C.hydroBlue}07`, fontSize:"0.68rem", color:C.structGrey, lineHeight:1.7 }}>
            <strong style={{ color:C.hydroBlue }}>Based on Indian Standards: </strong>IS:15797 · IS:1172 · IS:3370 · CGWB &nbsp;·&nbsp; <span style={{ color:C.aquiferTeal, cursor:"pointer" }} onClick={() => setActiveTab("references")}>View sources →</span>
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
