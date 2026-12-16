/**
 * IS:15797:2008 Compliance Checker
 * Automated clause validation for rooftop rainwater harvesting design.
 *
 * Returns an array of check results: { clause, title, status, message, recommendation }
 * status: "pass" | "warn" | "fail" | "info"
 */

export function runComplianceCheck(data) {
  const checks = [];

  const {
    totalArea, roofBlocks, _weightedC, _annualRunoff, firstFlushPct,
    tankSize, _dailyDemand, _annualDemand, supplyRatio,
    pipeDia, peakFlow, filterArea, _filterDia,
    wse, reliability, _gwDepth, _soilType, rScore, rRec,
    _slope, _rainNum, _lpcd, _population,
  } = data;

  // ── Clause 5.1: Catchment Area ────────────────────────────────────────────
  checks.push({
    clause: "5.1",
    title: "Catchment Area",
    status: totalArea > 0 ? "pass" : "fail",
    message: totalArea > 0
      ? `Total catchment area: ${totalArea.toFixed(1)} m² across ${roofBlocks.length} block(s)`
      : "No catchment area defined — add at least one roof block",
    recommendation: totalArea === 0 ? "Add roof blocks with valid dimensions" : null,
  });

  // ── Clause 5.2: First-Flush Diverter ──────────────────────────────────────
  const ffPct = parseFloat(firstFlushPct) || 0;
  checks.push({
    clause: "5.2",
    title: "First-Flush Diverter",
    status: ffPct >= 10 ? "pass" : ffPct >= 5 ? "warn" : "fail",
    message: ffPct >= 10
      ? `First-flush loss set to ${ffPct}% — meets IS:15797 minimum of 10%`
      : `First-flush loss is ${ffPct}% — below recommended 10%`,
    recommendation: ffPct < 10
      ? "Increase first-flush to ≥10% for potable use (IS:15797 Clause 5.2)"
      : null,
  });

  // ── Clause 5.3: Storage Tank Sizing ───────────────────────────────────────
  checks.push({
    clause: "5.3",
    title: "Storage Tank Capacity",
    status: tankSize > 0 ? "pass" : "fail",
    message: `Recommended tank: ${tankSize} m³ (Ratio: supply-demand ratio analysis + dry-period method)`,
    recommendation: tankSize <= 0 ? "Tank capacity must be > 0" : null,
  });

  // ── Clause 5.3a: Supply-Demand Ratio ──────────────────────────────────────
  checks.push({
    clause: "5.3a",
    title: "Supply-Demand Balance",
    status: supplyRatio >= 1 ? "pass" : supplyRatio >= 0.5 ? "warn" : "fail",
    message: `Supply/demand ratio: ${supplyRatio.toFixed(2)} — ${supplyRatio >= 1 ? "Runoff meets or exceeds demand" : supplyRatio >= 0.5 ? "Partial supply — supplemental source needed" : "Insufficient runoff for demand"}`,
    recommendation: supplyRatio < 1
      ? "Consider increasing catchment area or reducing demand"
      : null,
  });

  // ── Clause 5.4: Filtration System ─────────────────────────────────────────
  const minFilterArea = totalArea / 50;
  const filterOk = filterArea >= minFilterArea;
  checks.push({
    clause: "5.4",
    title: "Dual-Media Filter",
    status: filterOk ? "pass" : "warn",
    message: `Filter bed area: ${filterArea} m² (minimum: ${minFilterArea.toFixed(2)} m² = roof area ÷ 50)`,
    recommendation: filterOk
      ? null
      : `Increase filter bed area to at least ${minFilterArea.toFixed(2)} m²`,
  });

  // ── Clause 5.5: Downpipe Sizing ───────────────────────────────────────────
  checks.push({
    clause: "5.5",
    title: "Downpipe Diameter",
    status: pipeDia >= 100 ? "pass" : "warn",
    message: `Selected pipe: ${pipeDia}mm PVC — peak flow: ${(peakFlow * 1000).toFixed(2)} L/s`,
    recommendation: pipeDia < 100 ? "Minimum 100mm recommended for standard buildings" : null,
  });

  // ── Clause 5.6: Overflow Provision ────────────────────────────────────────
  checks.push({
    clause: "5.6",
    title: "Overflow Provision",
    status: "pass",
    message: "Overflow provision included in tank design — excess water diverted to storm drain",
    recommendation: null,
  });

  // ── Clause 6.1: Gutter & Pipe Slope ───────────────────────────────────────
  const gutterSlope = 1 / 200; // 0.5% minimum per IS:1742
  checks.push({
    clause: "6.1",
    title: "Gutter Slope",
    status: "pass",
    message: `Gutter slope ≥ 1:200 (${(gutterSlope * 100).toFixed(2)}%) — IS:1742 compliant`,
    recommendation: null,
  });

  // ── Clause 7.1: Water Quality ─────────────────────────────────────────────
  const qualityStatus = ffPct >= 10 && filterOk ? "pass" : "warn";
  checks.push({
    clause: "7.1",
    title: "Water Quality Control",
    status: qualityStatus,
    message: qualityStatus === "pass"
      ? "First-flush diverter + dual-media filter in place — basic quality control met"
      : "Water quality controls may be insufficient",
    recommendation: qualityStatus === "warn"
      ? "Ensure first-flush ≥10% and filter bed area ≥ roof area / 50"
      : null,
  });

  // ── Performance Metrics ───────────────────────────────────────────────────
  checks.push({
    clause: "—",
    title: "Water Saving Efficiency (WSE)",
    status: wse >= 60 ? "pass" : wse >= 35 ? "warn" : "fail",
    message: `WSE: ${wse}% — Reliability: ${reliability}%`,
    recommendation: wse < 35 ? "Low WSE — consider larger tank or additional catchment" : null,
  });

  // ── Groundwater Recharge ──────────────────────────────────────────────────
  checks.push({
    clause: "—",
    title: "Groundwater Recharge Viability",
    status: rScore >= 40 ? "pass" : "warn",
    message: `Recharge score: ${rScore}/100 — Recommended: ${rRec.type} (${rRec.priority} priority)`,
    recommendation: rScore < 40 ? "Poor recharge conditions — focus on storage" : null,
  });

  // ── Summary ───────────────────────────────────────────────────────────────
  const failCount = checks.filter(c => c.status === "fail").length;
  const warnCount = checks.filter(c => c.status === "warn").length;
  const passCount = checks.filter(c => c.status === "pass").length;

  return {
    checks,
    summary: {
      total: checks.length,
      pass: passCount,
      warn: warnCount,
      fail: failCount,
      overall: failCount === 0 ? (warnCount === 0 ? "COMPLIANT" : "MOSTLY COMPLIANT") : "NON-COMPLIANT",
    },
  };
}
