import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";

import {
  C, RUNOFF_COEFFICIENTS, BUILDING_TYPES, GW_ZONES, SOIL_DATA,
  ML_API, SEASONALITY_IDX,
} from "./constants";
import {
  calcMultiBlockRunoff, calcMonthlyRunoff, calcWaterBalance, calcWSE,
  calcReliability, calcRatioTank, calcDryPeriodTank, calcRechargeScore,
  calcRechargeRec, calcDesignParams,
} from "./utils/physics";
import { StepBar } from "./components/ui";
import Step1Panel from "./components/steps/Step1Panel";
import Step2Panel from "./components/steps/Step2Panel";
import Step3Panel from "./components/steps/Step3Panel";
import Step4Panel from "./components/steps/Step4Panel";
import ResultsPanel from "./components/ResultsPanel";

// Heavy / rarely-needed modules are loaded on demand to keep the initial bundle small.
const HelpModal = lazy(() => import("./components/HelpModal"));

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function JalSetuV6() {
  const [step,          setStep]         = useState(1);
  const [district,      setDistrict]     = useState("Amravati");
  const [customGW,      setCustomGW]     = useState(12);
  const [rainfall,      setRainfall]     = useState(870);
  const [slope,         setSlope]        = useState(2);
  const [firstFlushPct, setFirstFlushPct]= useState(10);
  const [dryMonths,     setDryMonths]    = useState(8);
  const [buildingType,  setBuildingType] = useState("Residential");
  const [population,    setPopulation]   = useState(6);
  const [customLPCD,    setCustomLPCD]   = useState("");
  const [soilType,      setSoilType]     = useState("Black Cotton Soil");
  const [roofBlocks,    setRoofBlocks]   = useState([
    { id: 1, length: 15, width: 12, roofType: "RCC / Concrete (Flat)" }
  ]);
  const [isMobile,      setIsMobile]     = useState(false);
  const [showResults,   setShowResults]  = useState(false);
  const [showHelp,      setShowHelp]     = useState(false);
  const [mlResult,      setMlResult]     = useState(null);
  const [mlLoading,     setMlLoading]    = useState(false);
  const [mlError,       setMlError]      = useState(null);
  const mlTimer = useRef(null);
  const nextId = useRef(2);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 820);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const addBlock = useCallback(() => {
    if (roofBlocks.length >= 6) return;
    setRoofBlocks(b => [...b, { id: nextId.current++, length: 10, width: 8, roofType: "RCC / Concrete (Flat)" }]);
  }, [roofBlocks.length]);

  const onUpdate = useCallback((id, key, val) => {
    setRoofBlocks(b => b.map(bl => bl.id === id ? { ...bl, [key]: val } : bl));
  }, []);

  const onRemove = useCallback((id) => {
    setRoofBlocks(b => b.filter(bl => bl.id !== id));
  }, []);

  const onLocationConfirm = useCallback(({ lat: _lat, lon: _lon, rainfall: rain, locationName }) => {
    setRainfall(rain);
    // Auto-detect district from location name
    const nameLower = (locationName || "").toLowerCase();
    const matchedDistrict = Object.keys(GW_ZONES).find(d => nameLower.includes(d.toLowerCase()));
    if (matchedDistrict && matchedDistrict !== "Custom") {
      setDistrict(matchedDistrict);
      // Auto-set dry months based on region
      if (nameLower.includes("marathwada") || nameLower.includes("aurangabad") || nameLower.includes("latur") || nameLower.includes("osmanabad") || nameLower.includes("nanded")) {
        setDryMonths(7);
      } else if (nameLower.includes("vidarbha") || nameLower.includes("nagpur") || nameLower.includes("wardha") || nameLower.includes("amravati") || nameLower.includes("chandrapur") || nameLower.includes("yavatmal")) {
        setDryMonths(6);
      } else {
        setDryMonths(5);
      }
    }
  }, []);

  // ── All derived values (memoised so ResultsPanel only re-renders on real changes) ──
  const derived = useMemo(() => {
    const gwInfo        = GW_ZONES[district] || GW_ZONES["Custom"];
    const gwDepth       = district === "Custom" ? (parseFloat(customGW) || 0) : (gwInfo.depth || 0);
    const rainNum       = parseFloat(rainfall) || 0;
    const popNum        = Math.max(parseInt(population) || 0, 0);
    const slopeNum      = parseFloat(slope) || 0;
    const ffFactor      = Math.min((parseFloat(firstFlushPct) || 0) / 100, 0.25);
    const dryMos        = Math.min(parseInt(dryMonths) || 8, 11);
    const lpcd          = (customLPCD !== "" && !isNaN(parseFloat(customLPCD)) && parseFloat(customLPCD) > 0)
                            ? parseFloat(customLPCD) : BUILDING_TYPES[buildingType].lpcd;
    const nonPotablePct = BUILDING_TYPES[buildingType].nonPotablePct;
    const totalArea     = roofBlocks.reduce((s, b) => s + Math.max((parseFloat(b.length)||0)*(parseFloat(b.width)||0),0), 0);
    const weightedC     = totalArea > 0
      ? roofBlocks.reduce((s,b) => { const a=Math.max((parseFloat(b.length)||0)*(parseFloat(b.width)||0),0); return s+a*(RUNOFF_COEFFICIENTS[b.roofType]?.C||0.80); }, 0) / totalArea
      : 0.80;
    const annualRunoff  = calcMultiBlockRunoff(roofBlocks, rainNum, ffFactor);
    const monthlyRunoff = calcMonthlyRunoff(rainNum, totalArea, weightedC, ffFactor);
    const dailyDemand   = (popNum * lpcd) / 1000;
    const annualDemand  = dailyDemand * 365;
    const supplyRatio   = annualDemand > 0 ? annualRunoff / annualDemand : 0;
    const tankSizeRatio = calcRatioTank(annualRunoff, annualDemand);
    const tankSizeDryPd = calcDryPeriodTank(popNum, lpcd, dryMos);
    const tankSize      = Math.max(tankSizeRatio, tankSizeDryPd);
    const waterBalance  = calcWaterBalance(monthlyRunoff, dailyDemand, tankSize);
    const wse           = calcWSE(waterBalance);
    const reliability   = calcReliability(waterBalance);
    const rScore        = calcRechargeScore(gwDepth, soilType, slopeNum, rainNum);
    const rRec          = calcRechargeRec(rScore, gwDepth, soilType, slopeNum);
    const dp            = calcDesignParams(totalArea, tankSize, weightedC, rainNum);
    const nonPotableAnn = annualDemand * nonPotablePct;
    const nonPotableWse = nonPotableAnn > 0 ? Math.min((annualRunoff / nonPotableAnn) * 100, 100).toFixed(1) : "0";
    const rechargeColor = gwInfo.recharge === "Good" ? C.rechargeGreen : gwInfo.recharge === "Poor" ? C.overflowRed : gwInfo.recharge === "Unknown" ? C.structGrey : C.soilAmber;
    const priorityColor = rRec.priority === "HIGH" ? C.rechargeGreen : rRec.priority === "MEDIUM" ? C.soilAmber : C.structGrey;
    const primaryRoofMaterial = (() => {
      let best = "RCC / Concrete (Flat)", bestArea = -1;
      roofBlocks.forEach(b => {
        const a = (parseFloat(b.length) || 0) * (parseFloat(b.width) || 0);
        if (a > bestArea) { bestArea = a; best = b.roofType; }
      });
      return best;
    })();

    return {
      annualRunoff, annualDemand, dailyDemand, lpcd, firstFlushPct, wse, reliability,
      nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
      roofBlocks, weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
      rScore, rRec, priorityColor, supplyRatio, dryMos, district, rainNum, slopeNum,
      soilType, popNum, buildingType, ffFactor, primaryRoofMaterial,
      mlResult, mlLoading, mlError,
    };
  }, [district, customGW, rainfall, population, slope, firstFlushPct, dryMonths,
      buildingType, customLPCD, soilType, roofBlocks, mlResult, mlLoading, mlError]);

  const {
    annualRunoff, annualDemand, dailyDemand, lpcd, wse, reliability,
    nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
    weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
    rScore, rRec, supplyRatio, dryMos, rainNum, slopeNum,
    popNum, primaryRoofMaterial,
  } = derived;

  // ── ML fetch (Objective 5) — calls the FastAPI backend once inputs are final ──
  useEffect(() => {
    if (step !== 4) return;
    if (mlTimer.current) clearTimeout(mlTimer.current);
    mlTimer.current = setTimeout(async () => {
      setMlLoading(true);
      setMlError(null);
      const payload = {
        rainfall_mm:       rainNum,
        seasonality_index: SEASONALITY_IDX,
        total_area_m2:     Math.max(totalArea, 1),
        runoff_coeff_C:    weightedC,
        first_flush_pct:   Math.min(Math.max(firstFlushPct, 0), 25),
        soil_k_mmhr:       SOIL_DATA[soilType]?.k ?? 0.05,
        gw_depth_m:        Math.max(gwDepth, 0),
        slope_pct:         Math.max(slopeNum, 0),
        population:        Math.max(popNum, 1),
        lpcd,
        dry_months:        dryMos,
        roof_age_yr:       15,
        roof_material:     primaryRoofMaterial,
        soil_type:         soilType,
        building_type:     buildingType,
        physics_harvest_m3: annualRunoff,
      };
      try {
        const res = await fetch(`${ML_API}/predict`, {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify(payload),
        });
        if (!res.ok) throw new Error(`Server responded ${res.status}`);
        const data = await res.json();
        setMlResult(data);
      } catch (err) {
        setMlError(err?.message || "Network error");
      } finally {
        setMlLoading(false);
      }
    }, 450);
    return () => { if (mlTimer.current) clearTimeout(mlTimer.current); };
  }, [step, rainNum, totalArea, weightedC, firstFlushPct, soilType, gwDepth,
      slopeNum, popNum, lpcd, dryMos, buildingType, primaryRoofMaterial, annualRunoff]);

  const steps = ["Location", "Your Roof", "Water Needs", "Soil & Ground"];

  // ── PDF Export (wires ML prediction into the report) ────────────────────────
  const handleExportPDF = useCallback(async () => {
    // jsPDF is heavy (~600 KB of chunks) — only load it when the report is requested.
    const { generatePDFReport } = await import("./utils/generatePDF");
    const topShap = mlResult?.explanation?.volume_waterfall?.slice(0, 8) || [];
    const probs = mlResult?.structure?.probabilities || {};
    const mlPrediction = mlResult
      ? {
          new: true,
          ml_volume_m3: mlResult.ml_prediction.harvest_volume_m3.toFixed(1),
          physics_volume_m3: mlResult.physics.harvest_volume_m3.toFixed(1),
          delta_pct: `${mlResult.physics.delta_pct > 0 ? "+" : ""}${mlResult.physics.delta_pct.toFixed(1)}%`,
          class: mlResult.structure.label.replace(/_/g, " "),
          confidence: mlResult.structure.confidence,
          probabilities_str: Object.entries(probs)
            .map(([k, v]) => `${k.replace(/_/g, " ")} ${(v * 100).toFixed(0)}%`)
            .join("  |  "),
          reason: `RandomForest (100 trees, physics-augmented) learned the systematic residual between fixed-C physics and observed yield. Recommended based on soil k, GW depth, slope, rainfall and roof characteristics at ${district}.`,
          topShap,
        }
      : undefined;

    generatePDFReport({
      district, rainNum, slopeNum, gwDepth, soilType, firstFlushPct, dryMos,
      totalArea, roofBlocks: roofBlocks.map(b => ({ ...b, roofCoeff: RUNOFF_COEFFICIENTS[b.roofType]?.C || 0.8 })),
      weightedC, annualRunoff, buildingType, popNum, lpcd,
      dailyDemand, annualDemand, supplyRatio, waterBalance,
      tankSize, tankSizeRatio, tankSizeDryPd, dp,
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, mlPrediction,
    });
  }, [district, rainNum, slopeNum, gwDepth, soilType, firstFlushPct, dryMos,
      totalArea, roofBlocks, weightedC, annualRunoff, buildingType, popNum, lpcd,
      dailyDemand, annualDemand, supplyRatio, waterBalance,
      tankSize, tankSizeRatio, tankSizeDryPd, dp,
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, mlResult]);

  const stepContent = (
    <div style={{ padding: "1.25rem 1.4rem", flex: 1, overflowY: "auto" }}>
      {step === 1 && <Step1Panel district={district} setDistrict={setDistrict} rainfall={rainfall} setRainfall={setRainfall} slope={slope} setSlope={setSlope} firstFlushPct={firstFlushPct} setFirstFlushPct={setFirstFlushPct} dryMonths={dryMonths} setDryMonths={setDryMonths} customGW={customGW} setCustomGW={setCustomGW} gwInfo={gwInfo} rechargeColor={rechargeColor} annualRunoff={annualRunoff} onLocationConfirm={onLocationConfirm} isMobile={isMobile} />}
      {step === 2 && <Step2Panel roofBlocks={roofBlocks} addBlock={addBlock} onUpdate={onUpdate} onRemove={onRemove} totalArea={totalArea} weightedC={weightedC} annualRunoff={annualRunoff} />}
      {step === 3 && <Step3Panel buildingType={buildingType} setBuildingType={setBuildingType} population={population} setPopulation={setPopulation} customLPCD={customLPCD} setCustomLPCD={setCustomLPCD} lpcd={lpcd} nonPotablePct={nonPotablePct} dailyDemand={dailyDemand} annualDemand={annualDemand} supplyRatio={supplyRatio} />}
      {step === 4 && <Step4Panel soilType={soilType} setSoilType={setSoilType} rScore={rScore} rRec={rRec} />}
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:C.mistWhite, fontFamily:"'IBM Plex Mono', monospace", color:C.graphite }}>
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=IBM+Plex+Mono:wght@300;400;500;600&display=swap" rel="stylesheet" />
      {showHelp && (
        <Suspense fallback={null}>
          <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
        </Suspense>
      )}
      <style>{`
        *, *::before, *::after { box-sizing: border-box; }
        input, select, button { font-family: 'IBM Plex Mono', monospace; }
        ::-webkit-scrollbar { width: 4px; height: 4px; }
        ::-webkit-scrollbar-thumb { background: ${C.concreteGrey}; border-radius: 2px; }
        ::-webkit-scrollbar-track { background: transparent; }
        @media (max-width: 380px) {
          input, select { font-size: 0.88rem !important; }
        }
      `}</style>

      {/* Header */}
      <div style={{ background:C.deepBlue, padding: isMobile ? "0 1rem" : "0 1.5rem", display:"flex", alignItems:"center", justifyContent:"space-between", height:"56px", flexShrink:0, borderBottom:`2px solid ${C.hydroBlue}` }}>
        <div style={{ display:"flex", alignItems:"center", gap:"0.8rem" }}>
          <div style={{ width:"34px", height:"34px", borderRadius:"8px", background:"rgba(66,165,245,0.2)", border:"1px solid rgba(66,165,245,0.35)", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, overflow:"hidden" }}>
            <svg width="24" height="24" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="32" cy="38" rx="16" ry="13" fill="#8B5E3C"/>
              <ellipse cx="32" cy="22" rx="12" ry="11" fill="#A0714F"/>
              <ellipse cx="22" cy="13" rx="5" ry="6" fill="#8B5E3C"/>
              <ellipse cx="22" cy="13" rx="3" ry="4" fill="#C4896A"/>
              <ellipse cx="42" cy="13" rx="5" ry="6" fill="#8B5E3C"/>
              <ellipse cx="42" cy="13" rx="3" ry="4" fill="#C4896A"/>
              <circle cx="27" cy="20" r="2.5" fill="#1E293B"/>
              <circle cx="37" cy="20" r="2.5" fill="#1E293B"/>
              <circle cx="27.8" cy="19.2" r="0.8" fill="#fff"/>
              <circle cx="37.8" cy="19.2" r="0.8" fill="#fff"/>
              <ellipse cx="32" cy="26" rx="4" ry="2.5" fill="#5C3A1E"/>
              <rect x="29" y="27.5" width="3" height="4" rx="1" fill="#F0F5FA"/>
              <rect x="32.5" y="27.5" width="3" height="4" rx="1" fill="#F0F5FA"/>
              <ellipse cx="32" cy="54" rx="13" ry="6" fill="#5C3A1E"/>
              <ellipse cx="32" cy="54" rx="10" ry="4" fill="#6B4226" opacity="0.6"/>
              <path d="M16 48 Q24 44 32 48 Q40 52 48 48" stroke="#42A5F5" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.7"/>
            </svg>
          </div>
          <div>
            <div style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:800, fontSize:"1.2rem", color:"#fff", letterSpacing:"0.04em", lineHeight:1 }}>
              JalSetu <span style={{ fontSize:"0.7rem", fontWeight:500, opacity:0.5 }}>v7</span>
            </div>
            <div style={{ fontSize:"0.55rem", color:"rgba(255,255,255,0.45)", letterSpacing:"0.1em", textTransform:"uppercase", marginTop:"2px" }}>
              Rainwater Harvesting Made Easy
            </div>
          </div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:"0.6rem" }}>
          <button
            onClick={() => setShowHelp(true)}
            style={{
              width: isMobile ? "32px" : "36px", height: isMobile ? "32px" : "36px",
              borderRadius: "8px", border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)", color: "#fff",
              cursor: "pointer", fontSize: isMobile ? "0.85rem" : "1rem",
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.15s", backdropFilter: "blur(4px)",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
            title="Help & Instructions"
          >?</button>
        </div>
      </div>

      <StepBar step={step} steps={steps} onStep={setStep} />

      {/* Mobile results overlay */}
      {isMobile && showResults && (
        <div style={{ position:"fixed", inset:0, background:C.mistWhite, zIndex:100, overflowY:"auto", paddingTop:"56px" }}>
          <div style={{ background:C.deepBlue, position:"fixed", top:0, left:0, right:0, height:"56px", display:"flex", alignItems:"center", padding:"0 1rem", zIndex:101, gap:"0.75rem" }}>
            <button onClick={() => setShowResults(false)} style={{ background:"rgba(255,255,255,0.15)", border:"none", color:"#fff", borderRadius:"7px", padding:"0.42rem 0.8rem", cursor:"pointer", fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.75rem" }}>← Back</button>
            <span style={{ fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color:"#fff", fontSize:"1.05rem" }}>Assessment Results</span>
            <button onClick={handleExportPDF} style={{ marginLeft:"auto", background:"rgba(255,255,255,0.2)", border:"1px solid rgba(255,255,255,0.25)", color:"#fff", borderRadius:"7px", padding:"0.42rem 0.8rem", cursor:"pointer", fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.72rem", fontWeight:600 }}>📄 PDF</button>
          </div>
          <ResultsPanel isMobile={isMobile} derived={derived} />
        </div>
      )}

      {/* Main layout */}
      <div style={{ display:"flex", height:`calc(100vh - ${56+46}px)`, overflow:"hidden" }}>
        {/* Input panel */}
        <div style={{ width: isMobile ? "100%" : "360px", flexShrink:0, background:C.pureWhite, borderRight: isMobile ? "none" : `1px solid ${C.lightBorder}`, display:"flex", flexDirection:"column", overflow:"hidden" }}>
          {stepContent}
          {/* Nav */}
          <div style={{ padding:"0.85rem 1.4rem 1rem", borderTop:`1px solid ${C.lightBorder}`, background:C.pureWhite, display:"flex", gap:"0.6rem", flexShrink:0, alignItems:"stretch" }}>
            {step > 1 && (
              <button onClick={() => setStep(s => Math.max(s-1, 1))}
                style={{ flex:"0 0 auto", minWidth:"80px", padding:"0.72rem 1rem", background:C.pureWhite, border:`1.5px solid ${C.lightBorder}`, borderRadius:"9px", color:C.structGrey, fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.82rem", cursor:"pointer", fontWeight:500, whiteSpace:"nowrap" }}
                onMouseEnter={e => e.target.style.borderColor=C.hydroBlue}
                onMouseLeave={e => e.target.style.borderColor=C.lightBorder}
              >← Back</button>
            )}
            {step === 4 && !isMobile && (
              <button onClick={handleExportPDF}
                style={{ flex:"0 0 auto", padding:"0.72rem 1rem", background:C.pureWhite, border:`1.5px solid ${C.hydroBlue}40`, borderRadius:"9px", color:C.hydroBlue, fontFamily:"'IBM Plex Mono', monospace", fontSize:"0.78rem", cursor:"pointer", fontWeight:600, whiteSpace:"nowrap" }}
                onMouseEnter={e => e.target.style.background=`${C.hydroBlue}10`}
                onMouseLeave={e => e.target.style.background=C.pureWhite}
                title="Download PDF assessment report including ML prediction"
              >📄 PDF</button>
            )}
            <button onClick={() => { if (step < 4) setStep(s => s+1); else if (isMobile) setShowResults(true); }}
              style={{ flex:1, padding:"0.72rem 1rem", background: step===4 ? C.rechargeGreen : C.hydroBlue, border:"none", borderRadius:"9px", color:"#fff", fontFamily:"'IBM Plex Mono', monospace", fontSize: isMobile ? "0.78rem" : "0.82rem", cursor:"pointer", fontWeight:700, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}
              onMouseEnter={e => e.target.style.opacity="0.88"}
              onMouseLeave={e => e.target.style.opacity="1"}
            >
              {step < 4 ? `Next: ${steps[step]} →` : isMobile ? "View Full Report →" : "✓ Assessment Complete"}
            </button>
          </div>
        </div>
        {!isMobile && (
          <div style={{ flex:1, overflowY:"auto" }}>
            <ResultsPanel isMobile={isMobile} derived={derived} />
          </div>
        )}
      </div>
    </div>
  );
}
