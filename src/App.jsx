import { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from "react";

import {
  C, RUNOFF_COEFFICIENTS, BUILDING_TYPES, GW_ZONES,
  getMonthlyDist, getSeasonalityIndex,
} from "./constants";
import {
  calcMultiBlockRunoff, calcMonthlyRunoff, calcWaterBalance, calcWSE,
  calcReliability, calcRatioTank, calcDryPeriodTank, calcRechargeScore,
  calcRechargeRec, calcDesignParams,
} from "./utils/physics";
import { buildMlPayload, predictHarvest, checkMlHealth } from "./utils/mlClient";
import { StepBar } from "./components/ui";
import Step1Panel from "./components/steps/Step1Panel";
import Step2Panel from "./components/steps/Step2Panel";
import Step3Panel from "./components/steps/Step3Panel";
import Step4Panel from "./components/steps/Step4Panel";
import ResultsPanel from "./components/ResultsPanel";

// Heavy / rarely-needed modules are loaded on demand to keep the initial bundle small.
const HelpModal = lazy(() => import("./components/HelpModal"));

// ─── STICKY LIVE SUMMARY CARD ─────────────────────────────────────────────────
function StickyLiveCard({ show, onToggle, annualRunoff, wse, tankSize, supplyRatio, isMobile, isTablet }) {
  if (isMobile || isTablet) return null;
  return (
    <div style={{
      position: "fixed", bottom: "1.5rem", right: "1.5rem", zIndex: 50,
      transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
      transform: show ? "translateY(0)" : "translateY(calc(100% - 44px))",
    }}>
      <div style={{
        background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
        borderRadius: "14px", boxShadow: C.shadowLg, overflow: "hidden",
        width: "280px",
      }}>
        <button onClick={onToggle} style={{
          width: "100%", padding: "0.6rem 0.9rem",
          background: `linear-gradient(135deg, ${C.deepBlue}, ${C.hydroBlue})`,
          border: "none", cursor: "pointer", display: "flex", alignItems: "center",
          justifyContent: "space-between", color: "#fff",
        }}>
          <span style={{ fontSize: "0.65rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
            ⚡ Live Summary
          </span>
          <span style={{ fontSize: "0.7rem", opacity: 0.7 }}>{show ? "▼" : "▲"}</span>
        </button>
        {show && (
          <div style={{ padding: "0.75rem 0.9rem" }}>
            {[
              ["Runoff", `${annualRunoff.toFixed(0)} m³/yr`, C.hydroBlue],
              ["WSE", `${wse}%`, wse >= 60 ? C.rechargeGreen : wse >= 35 ? C.soilAmber : C.overflowRed],
              ["Tank", `${tankSize} m³`, C.monsoonBlue],
              ["Ratio", supplyRatio.toFixed(2), supplyRatio >= 1 ? C.rechargeGreen : C.overflowRed],
            ].map(([label, val, col]) => (
              <div key={label} style={{
                display: "flex", justifyContent: "space-between", alignItems: "center",
                padding: "0.25rem 0", fontSize: "0.73rem",
              }}>
                <span style={{ color: C.structGrey }}>{label}</span>
                <strong style={{ color: col, fontFamily: "'Barlow Condensed', sans-serif", fontSize: "0.9rem" }}>{val}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── LOCAL STORAGE HELPERS ────────────────────────────────────────────────────
const STORAGE_KEY = "jalsetu_v6_state";

function loadSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (saved && typeof saved === "object" && saved.district) return saved;
  } catch {}
  return null;
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function JalSetuV6() {
  const saved = useRef(loadSavedState()).current;

  const [step,          setStep]         = useState(1);
  const [district,      setDistrict]     = useState(saved?.district ?? "Amravati");
  const [customGW,      setCustomGW]     = useState(saved?.customGW ?? 12);
  const [rainfall,      setRainfall]     = useState(saved?.rainfall ?? 870);
  const [slope,         setSlope]        = useState(saved?.slope ?? 2);
  const [firstFlushPct, setFirstFlushPct]= useState(saved?.firstFlushPct ?? 10);
  const [dryMonths,     setDryMonths]    = useState(saved?.dryMonths ?? 8);
  const [buildingType,  setBuildingType] = useState(saved?.buildingType ?? "Residential");
  const [population,    setPopulation]   = useState(saved?.population ?? 6);
  const [customLPCD,    setCustomLPCD]   = useState(saved?.customLPCD ?? "");
  const [soilType,      setSoilType]     = useState(saved?.soilType ?? "Black Cotton Soil");
  const [roofAge,       setRoofAge]      = useState(saved?.roofAge ?? 15);
  const [roofBlocks,    setRoofBlocks]   = useState(saved?.roofBlocks ?? [
    { id: 1, length: 15, width: 12, roofType: "RCC / Concrete (Flat)" }
  ]);
  const [screenSize, setScreenSize] = useState("desktop");
  const [showResults,   setShowResults]  = useState(false);
  const [showSticky,    setShowSticky]   = useState(false);
  const [showHelp,      setShowHelp]     = useState(false);
  const [mlResult,      setMlResult]     = useState(null);
  const [mlLoading,     setMlLoading]    = useState(false);
  const [mlError,       setMlError]      = useState(null);
  const [mlStatus,      setMlStatus]     = useState("idle");
  const nextId = useRef(saved ? (Math.max(...(saved?.roofBlocks ?? []).map(b => b.id), 0) + 1) : 2);
  const mlTimer = useRef(null);
  const isMobile = screenSize === "mobile";
  const isTablet = screenSize === "tablet";

  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      if (w < 640) setScreenSize("mobile");
      else if (w < 1100) setScreenSize("tablet");
      else setScreenSize("desktop");
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Auto-save to localStorage on every state change
  useEffect(() => {
    saveState({ district, customGW, rainfall, slope, firstFlushPct, dryMonths,
      buildingType, population, customLPCD, soilType, roofAge, roofBlocks });
  }, [district, customGW, rainfall, slope, firstFlushPct, dryMonths,
      buildingType, population, customLPCD, soilType, roofAge, roofBlocks]);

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
    const monthlyDist   = getMonthlyDist(district);
    const seasonalityIdx = getSeasonalityIndex(district);
    const roofAgeYr     = Math.min(Math.max(parseFloat(roofAge) || 0, 0), 50);
    const monthlyRunoff = calcMonthlyRunoff(rainNum, totalArea, weightedC, ffFactor, monthlyDist);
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
      seasonalityIdx, roofAgeYr, monthlyDist,
      mlResult, mlLoading, mlError, mlStatus,
    };
  }, [district, customGW, rainfall, population, slope, firstFlushPct, dryMonths,
      buildingType, customLPCD, soilType, roofAge, roofBlocks, mlResult, mlLoading, mlError, mlStatus]);

  const {
    annualRunoff, annualDemand, dailyDemand, lpcd, wse, reliability,
    nonPotableWse, nonPotablePct, tankSize, tankSizeRatio, tankSizeDryPd, totalArea,
    weightedC, dp, gwDepth, gwInfo, rechargeColor, monthlyRunoff, waterBalance,
    rScore, rRec, supplyRatio, dryMos, rainNum, slopeNum,
    popNum, primaryRoofMaterial, seasonalityIdx, roofAgeYr,
  } = derived;

  // ── ML health warm-up — also reduces cold-start latency on free-tier hosts ──
  useEffect(() => {
    const controller = new AbortController();
    setMlStatus("checking");
    checkMlHealth({ signal: controller.signal })
      .then(data => setMlStatus(data?.status === "ready" ? "online" : "offline"))
      .catch(err => {
        if (err?.name !== "AbortError") setMlStatus("offline");
      });
    return () => controller.abort();
  }, []);

  // ── ML fetch (Objective 5) — calls the FastAPI backend once inputs are final ──
  // The cleanup aborts stale requests so an older response can never overwrite a
  // newer prediction after the user edits inputs.
  useEffect(() => {
    if (step !== 4) return;
    const controller = new AbortController();
    let active = true;
    if (mlTimer.current) clearTimeout(mlTimer.current);

    mlTimer.current = setTimeout(async () => {
      if (!active) return;
      setMlLoading(true);
      setMlError(null);
      const payload = buildMlPayload({
        rainNum, totalArea, weightedC, firstFlushPct, soilType, gwDepth,
        slopeNum, popNum, lpcd, dryMos, buildingType, primaryRoofMaterial,
        annualRunoff, seasonalityIdx, roofAgeYr,
      });
      try {
        const data = await predictHarvest(payload, { signal: controller.signal });
        if (!active) return;
        setMlResult(data);
        setMlStatus("online");
      } catch (err) {
        if (!active || err?.name === "AbortError") return;
        setMlError(err?.message || "Network error");
        // A 4xx means the service is reachable but rejected the input; only
        // network failures, timeouts, 429 and 5xx mean the service is offline.
        const rejectedInput = err?.status >= 400 && err.status < 500 && err.status !== 429;
        setMlStatus(rejectedInput ? "online" : "offline");
      } finally {
        if (active) setMlLoading(false);
      }
    }, 450);

    return () => {
      active = false;
      controller.abort();
      if (mlTimer.current) clearTimeout(mlTimer.current);
    };
  }, [step, rainNum, totalArea, weightedC, firstFlushPct, soilType, gwDepth,
      slopeNum, popNum, lpcd, dryMos, buildingType, primaryRoofMaterial, annualRunoff,
      seasonalityIdx, roofAgeYr]);

  const mlStatusLabel = mlStatus === "online" ? "AI Online"
    : mlStatus === "checking" ? "Checking AI…"
    : mlStatus === "offline" ? "AI Offline" : "AI Idle";
  const mlStatusColor = mlStatus === "online" ? C.rechargeGreen
    : mlStatus === "checking" ? C.soilAmber
    : mlStatus === "offline" ? C.overflowRed : C.concreteGrey;

  const steps = ["Site & Rain", "Roof Blocks", "Demand", "Subsurface"];

  // Step completion: each step is "complete" if it has valid required data
  const completedSteps = [
    // Step 1: district, rainfall, slope set
    (district !== "" && rainNum > 0 && slopeNum >= 0),
    // Step 2: at least one block with area > 0
    (totalArea > 0),
    // Step 3: population > 0
    (popNum > 0),
    // Step 4: soilType selected
    (soilType !== ""),
  ].map((ok, i) => ok ? i + 1 : -1).filter(n => n > 0);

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
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, roofAgeYr, mlPrediction,
    });
  }, [district, rainNum, slopeNum, gwDepth, soilType, firstFlushPct, dryMos,
      totalArea, roofBlocks, weightedC, annualRunoff, buildingType, popNum, lpcd,
      dailyDemand, annualDemand, supplyRatio, waterBalance,
      tankSize, tankSizeRatio, tankSizeDryPd, dp,
      wse, reliability, nonPotableWse, rScore, rRec, monthlyRunoff, roofAgeYr, mlResult]);

  const stepContent = (
    <div style={{ padding: isMobile ? "1rem" : "1.5rem", flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
      {step === 1 && <Step1Panel district={district} setDistrict={setDistrict} rainfall={rainfall} setRainfall={setRainfall} slope={slope} setSlope={setSlope} firstFlushPct={firstFlushPct} setFirstFlushPct={setFirstFlushPct} dryMonths={dryMonths} setDryMonths={setDryMonths} customGW={customGW} setCustomGW={setCustomGW} gwInfo={gwInfo} rechargeColor={rechargeColor} annualRunoff={annualRunoff} seasonalityIdx={seasonalityIdx} onLocationConfirm={onLocationConfirm} isMobile={isMobile} />}
      {step === 2 && <Step2Panel roofBlocks={roofBlocks} addBlock={addBlock} onUpdate={onUpdate} onRemove={onRemove} totalArea={totalArea} weightedC={weightedC} annualRunoff={annualRunoff} roofAge={roofAge} setRoofAge={setRoofAge} />}
      {step === 3 && <Step3Panel buildingType={buildingType} setBuildingType={setBuildingType} population={population} setPopulation={setPopulation} customLPCD={customLPCD} setCustomLPCD={setCustomLPCD} lpcd={lpcd} nonPotablePct={nonPotablePct} dailyDemand={dailyDemand} annualDemand={annualDemand} supplyRatio={supplyRatio} />}
      {step === 4 && <Step4Panel soilType={soilType} setSoilType={setSoilType} rScore={rScore} rRec={rRec} />}
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.mistWhite, fontFamily: "'IBM Plex Mono', monospace", color: C.graphite }}>
      <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=IBM+Plex+Mono:wght@300;400;500;600&display=swap" rel="stylesheet" />
      {showHelp && (
        <Suspense fallback={null}>
          <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
        </Suspense>
      )}
      <style>{`
        *, *::before, *::after { box-sizing: border-box; }
        html { -webkit-text-size-adjust: 100%; }
        input, select, button { font-family: 'IBM Plex Mono', monospace; }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-thumb { background: ${C.concreteGrey}; border-radius: 3px; }
        ::-webkit-scrollbar-track { background: transparent; }
        button:focus-visible {
          outline: 2px solid ${C.hydroBlue};
          outline-offset: 2px;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }

        /* ── Mobile (<640px) ── */
        @media (max-width: 639px) {
          input, select { font-size: 16px !important; padding: 0.85rem 1rem !important; min-height: 48px; }
          .btn-nav, .btn-action { min-height: 44px !important; }
          .hide-mobile { display: none !important; }
        }

        /* ── Tablet (640–1099px) ── */
        @media (min-width: 640px) and (max-width: 1099px) {
          .hide-tablet { display: none !important; }
        }

        /* ── Desktop (≥1100px) ── */
        @media (min-width: 1100px) {
          .hide-desktop { display: none !important; }
        }

        /* ── Print ── */
        @media print {
          body { background: #fff !important; }
          * { box-shadow: none !important; }
          button, nav, [data-no-print], .no-print { display: none !important; }
          .results-panel { padding: 0 !important; background: #fff !important; }
          .results-panel > div { break-inside: avoid; }
          table { page-break-inside: avoid; }
          .metric-card { break-inside: avoid; }
          a { text-decoration: none; color: inherit; }
        }
      `}</style>

      {/* Header */}
      <div className="no-print" style={{
        background: `linear-gradient(135deg, ${C.deepBlue}, ${C.hydroBlue})`,
        padding: isMobile ? "0 1rem" : "0 1.5rem", display: "flex", alignItems: "center",
        justifyContent: "space-between", height: "60px", flexShrink: 0,
        borderBottom: `2px solid ${C.aquiferTeal}40`,
        boxShadow: "0 2px 12px rgba(10,53,96,0.15)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: isMobile ? "0.6rem" : "0.9rem" }}>
          <div style={{
            width: isMobile ? "32px" : "38px", height: isMobile ? "32px" : "38px", borderRadius: isMobile ? "8px" : "10px",
            background: "rgba(66,165,245,0.15)", border: "1px solid rgba(66,165,245,0.3)",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0, overflow: "hidden",
          }}>
            <svg width="26" height="26" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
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
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800,
              fontSize: isMobile ? "1.1rem" : "1.3rem", color: "#fff", letterSpacing: "0.04em", lineHeight: 1,
            }}>
              JalSetu <span style={{ fontSize: "0.65rem", fontWeight: 500, opacity: 0.5, marginLeft: "0.2rem" }}></span>
            </div>
            <div style={{
              fontSize: isMobile ? "0.45rem" : "0.52rem", color: "rgba(255,255,255,0.45)", letterSpacing: "0.12em",
              textTransform: "uppercase", marginTop: "3px",
            }}>
              Rooftop RWH Assessment · IS:15797 · CGWB · Multi-Block · WSE
            </div>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.9rem" }}>
          {!isMobile && (
            <div style={{ fontSize: "0.55rem", color: "rgba(255,255,255,0.35)", textAlign: "right", lineHeight: 1.8 }}>
              <div>IS:15797:2008 · IS:1172 · CGWB Guidelines</div>
              <div>Multi-Block WSE Engine</div>
            </div>
          )}
          <div
            title={`AI service status: ${mlStatusLabel}`}
            aria-label={`AI service status: ${mlStatusLabel}`}
            style={{
              display: "flex", alignItems: "center", gap: "0.35rem",
              padding: isMobile ? "0.3rem 0.45rem" : "0.28rem 0.65rem",
              borderRadius: "100px", background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.18)",
            }}
          >
            <span style={{
              width: "7px", height: "7px", borderRadius: "50%",
              background: mlStatusColor, boxShadow: `0 0 6px ${mlStatusColor}`, flexShrink: 0,
            }} />
            {!isMobile && (
              <span style={{
                fontSize: "0.56rem", color: "#fff", fontWeight: 600,
                letterSpacing: "0.04em", whiteSpace: "nowrap",
              }}>{mlStatusLabel}</span>
            )}
          </div>
          <button
            onClick={() => setShowHelp(true)}
            title="Help & Instructions"
            style={{
              width: isMobile ? "32px" : "36px", height: isMobile ? "32px" : "36px",
              borderRadius: "8px", border: "1px solid rgba(255,255,255,0.2)",
              background: "rgba(255,255,255,0.1)", color: "#fff",
              cursor: "pointer", fontSize: isMobile ? "0.85rem" : "1rem", fontWeight: 700,
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.2)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.1)"; }}
          >?</button>
        </div>
      </div>

      <div className="no-print">
        <StepBar step={step} steps={steps} onStep={setStep} completedSteps={completedSteps} isMobile={isMobile} />
      </div>

      {/* Mobile / tablet results overlay */}
      {(isMobile || isTablet) && showResults && (
        <div style={{
          position: "fixed", inset: 0, background: C.mistWhite, zIndex: 100,
          overflowY: "auto", paddingTop: "60px", animation: "fadeIn 0.2s ease",
        }}>
          <div style={{
            background: `linear-gradient(135deg, ${C.deepBlue}, ${C.hydroBlue})`,
            position: "fixed", top: 0, left: 0, right: 0, height: "60px",
            display: "flex", alignItems: "center", padding: "0 1.2rem", zIndex: 101, gap: "0.8rem",
            boxShadow: "0 2px 12px rgba(10,53,96,0.15)",
          }}>
            <button className="btn-action" onClick={() => setShowResults(false)} style={{
              background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)",
              color: "#fff", borderRadius: "8px", padding: isMobile ? "0.55rem 1rem" : "0.45rem 0.9rem",
              cursor: "pointer", minHeight: isMobile ? "44px" : undefined,
              fontFamily: "'IBM Plex Mono', monospace", fontSize: isMobile ? "0.82rem" : "0.78rem", fontWeight: 500,
              display: "flex", alignItems: "center", gap: "0.3rem", transition: "all 0.15s ease",
            }}>← Back</button>
            <span style={{
              fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700,
              color: "#fff", fontSize: "1.1rem",
            }}>Assessment Results</span>
            <button onClick={handleExportPDF} style={{
              marginLeft: "auto", background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.25)",
              color: "#fff", borderRadius: "8px", padding: "0.45rem 0.85rem", cursor: "pointer",
              fontFamily: "'IBM Plex Mono', monospace", fontSize: "0.75rem", fontWeight: 600,
            }}>📄 PDF</button>
          </div>
          <ResultsPanel isMobile={true} derived={derived} />
        </div>
      )}

      {/* Main layout */}
      <div style={{ display: "flex", height: `calc(100vh - ${60 + 48}px)`, overflow: "hidden" }}>
        {/* Input panel */}
        <div style={{
          width: isMobile ? "100%" : isTablet ? "340px" : "380px",
          flexShrink: 0, background: C.pureWhite,
          borderRight: isMobile ? "none" : `1px solid ${C.lightBorder}`,
          display: "flex", flexDirection: "column", overflow: "hidden",
        }}>
          {stepContent}
          {/* Nav buttons */}
          <div style={{
            padding: isMobile ? "0.85rem 1rem 1rem" : "1rem 1.5rem 1.25rem",
            borderTop: `1px solid ${C.lightBorder}`,
            background: C.pureWhite, display: "flex", gap: "0.7rem",
            flexShrink: 0, alignItems: "stretch",
          }}>
            {step > 1 && (
              <button className="btn-nav" onClick={() => setStep(s => Math.max(s - 1, 1))} style={{
                flex: "0 0 auto", minWidth: isMobile ? "70px" : "85px",
                padding: isMobile ? "0.7rem 0.8rem" : "0.75rem 1rem",
                background: C.pureWhite, border: `1.5px solid ${C.lightBorder}`, borderRadius: "10px",
                color: C.structGrey, fontFamily: "'IBM Plex Mono', monospace",
                fontSize: isMobile ? "0.78rem" : "0.82rem", cursor: "pointer", fontWeight: 500, whiteSpace: "nowrap",
              }}>← Back</button>
            )}
            {step === 4 && !isMobile && (
              <button className="btn-nav" onClick={handleExportPDF} title="Download PDF assessment report including ML prediction"
                style={{
                  flex: "0 0 auto", padding: "0.75rem 1rem",
                  background: C.pureWhite, border: `1.5px solid ${C.hydroBlue}40`, borderRadius: "10px",
                  color: C.hydroBlue, fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: "0.78rem", cursor: "pointer", fontWeight: 600, whiteSpace: "nowrap",
                }}>📄 PDF</button>
            )}
            <button className="btn-nav" onClick={() => {
              if (step < 4) setStep(s => s + 1);
              else if (isMobile || isTablet) setShowResults(true);
            }} style={{
              flex: 1,
              padding: isMobile ? "0.7rem 1rem" : "0.75rem 1.25rem",
              background: step === 4
                ? `linear-gradient(135deg, ${C.rechargeGreen}, ${C.aquiferTeal})`
                : `linear-gradient(135deg, ${C.hydroBlue}, ${C.hydroBlueLight})`,
              border: "none", borderRadius: "10px", color: "#fff",
              fontFamily: "'IBM Plex Mono', monospace",
              fontSize: isMobile ? "0.78rem" : "0.85rem",
              cursor: "pointer", fontWeight: 700, whiteSpace: "nowrap",
              overflow: "hidden", textOverflow: "ellipsis",
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem",
            }}>
              {step < 4
                ? `Next: ${steps[step]} →`
                : (isMobile || isTablet) ? "📊 View Full Report" : "✓ Assessment Complete"}
            </button>
          </div>
        </div>
        {!isMobile && !isTablet && (
          <div style={{ flex: 1, overflowY: "auto", background: C.mistWhite }}>
            <ResultsPanel isMobile={false} derived={derived} />
          </div>
        )}
      </div>

      {/* Sticky live summary (desktop only) */}
      <div className="no-print">
        <StickyLiveCard
          show={showSticky}
          onToggle={() => setShowSticky(s => !s)}
          annualRunoff={annualRunoff}
          wse={wse}
          tankSize={tankSize}
          supplyRatio={supplyRatio}
          isMobile={isMobile}
          isTablet={isTablet}
        />
      </div>
    </div>
  );
}
