/**
 * PDF Report Generator — jsPDF
 * Generates a downloadable A4 PDF report with all assessment data.
 */
import { jsPDF } from "jspdf";

export function generatePDFReport(data) {
  const doc = new jsPDF("p", "mm", "a4");
  const W = 210, H = 297;
  const M = 18; // margin
  const CW = W - 2 * M;
  let y = M;

  const COLORS = {
    blue: [15, 76, 129],
    teal: [0, 166, 166],
    green: [46, 125, 50],
    amber: [217, 119, 6],
    red: [198, 40, 40],
    grey: [100, 116, 139],
    dark: [30, 41, 59],
    white: [255, 255, 255],
    lightBg: [244, 247, 251],
  };

  function setFont(size, style = "normal") {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  }

  function setColor(rgb) {
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
  }

  function setFill(rgb) {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
  }

  function setDraw(rgb) {
    doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  }

  function _lineSep() {
    setDraw([226, 232, 240]);
    doc.line(M, y, W - M, y);
    y += 3;
  }

  function checkPage(needed = 20) {
    if (y + needed > H - M) {
      doc.addPage();
      y = M;
    }
  }

  // ── HEADER ─────────────────────────────────────────────────────────────────
  setFill(COLORS.blue);
  doc.rect(0, 0, W, 42, "F");

  setFont(20, "bold");
  setColor(COLORS.white);
  doc.text("JalSetu AI", M, 18);

  setFont(9);
  doc.text("Rooftop Rainwater Harvesting Assessment Report", M, 26);

  setFont(7);
  setColor([180, 200, 220]);
  doc.text(
    `Generated: ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}  |  IS:15797:2008  |  CGWB Guidelines`,
    M,
    34
  );

  y = 50;

  // ── HELPER: SECTION TITLE ──────────────────────────────────────────────────
  function sectionTitle(title) {
    checkPage(18);
    setFont(11, "bold");
    setColor(COLORS.teal);
    doc.text(title, M, y);
    y += 1;
    setDraw(COLORS.teal);
    doc.setLineWidth(0.5);
    doc.line(M, y, M + doc.getTextWidth(title), y);
    doc.setLineWidth(0.2);
    y += 6;
  }

  // ── HELPER: KEY-VALUE ROW ──────────────────────────────────────────────────
  function kvRow(key, val, col = COLORS.dark) {
    checkPage(7);
    setFont(8);
    setColor(COLORS.grey);
    doc.text(key, M + 2, y);
    setFont(8, "bold");
    setColor(col);
    doc.text(String(val), W - M - 2, y, { align: "right" });
    y += 5;
  }

  // ── HELPER: TABLE ──────────────────────────────────────────────────────────
  function dataTable(headers, rows, colWidths) {
    checkPage(rows.length * 6 + 14);
    // Header
    setFill(COLORS.lightBg);
    doc.rect(M, y - 3.5, CW, 6, "F");
    setFont(6.5, "bold");
    setColor(COLORS.grey);
    let x = M + 2;
    headers.forEach((h, i) => {
      doc.text(h, x, y);
      x += colWidths[i];
    });
    y += 5;
    // Rows
    setFont(7);
    rows.forEach((row, ri) => {
      checkPage(6);
      if (ri % 2 === 1) {
        setFill([248, 250, 252]);
        doc.rect(M, y - 3.5, CW, 5.5, "F");
      }
      let x = M + 2;
      row.forEach((cell, ci) => {
        setColor(ci === 0 ? COLORS.dark : COLORS.grey);
        doc.text(String(cell), x, y);
        x += colWidths[ci];
      });
      y += 5.5;
    });
    y += 2;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 1: SITE DATA
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("1. SITE DATA");
  kvRow("District", data.district);
  kvRow("Annual Rainfall", `${data.rainNum} mm`);
  kvRow("Ground Slope", `${data.slopeNum}%`);
  kvRow("GW Depth", `${data.gwDepth} m BGL`);
  kvRow("Soil Type", data.soilType);
  kvRow("Roof Age", `${data.roofAgeYr ?? 15} years`);
  kvRow("First-Flush Loss", `${data.firstFlushPct}%`);
  kvRow("Dry Season", `${data.dryMos} months`);
  y += 3;

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 2: CATCHMENT
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("2. ROOF CATCHMENT");
  kvRow("Total Area", `${data.totalArea.toFixed(1)} m²`);
  kvRow("Roof Blocks", data.roofBlocks.length);
  kvRow("Weighted C", data.weightedC.toFixed(3));
  kvRow("Annual Runoff", `${data.annualRunoff.toFixed(1)} m³/yr`, COLORS.blue);
  y += 2;

  const roofHeaders = ["Block", "Length", "Width", "Area", "Roof Type", "C"];
  const roofWidths = [15, 20, 20, 22, 65, 18];
  const roofRows = data.roofBlocks.map((b, i) => [
    `#${i + 1}`,
    `${b.length} m`,
    `${b.width} m`,
    `${(b.length * b.width).toFixed(0)} m²`,
    b.roofType,
    String(b.roofCoeff || 0.8),
  ]);
  dataTable(roofHeaders, roofRows, roofWidths);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 3: WATER DEMAND
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("3. WATER DEMAND");
  kvRow("Building Type", data.buildingType);
  kvRow("Population", data.popNum);
  kvRow("LPCD", `${data.lpcd} L/day/person`);
  kvRow("Daily Demand", `${(data.dailyDemand * 1000).toFixed(0)} L/day`);
  kvRow("Annual Demand", `${data.annualDemand.toFixed(1)} m³/yr`);
  kvRow("Supply Ratio", data.supplyRatio.toFixed(3));
  y += 3;

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 4: TANK DESIGN
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("4. STORAGE TANK DESIGN");
  kvRow("Ratio Method", `${data.tankSizeRatio} m³`);
  kvRow("Dry-Period Method", `${data.tankSizeDryPd} m³`);
  kvRow("Recommended Tank", `${data.tankSize} m³`, COLORS.green);
  kvRow("Tank Dimensions", `${data.dp.tankL} × ${data.dp.tankB} × ${data.dp.tankD} m`);
  kvRow("First-Flush Volume", `${data.dp.firstFlushVol} L`);
  y += 3;

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 5: FILTRATION & CONVEYANCE
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("5. FILTRATION & CONVEYANCE");
  kvRow("Filter Bed Area", `${data.dp.filterArea} m²`);
  kvRow("Filter Diameter", `${data.dp.filterDia} m`);
  kvRow("Downpipe Diameter", `${data.dp.pipeDia} mm PVC`);
  kvRow("Peak Flow", `${(data.dp.peakFlow * 1000).toFixed(2)} L/s`);
  kvRow("Flow Velocity", `${data.dp.velocity} m/s`);
  y += 3;

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 6: PERFORMANCE
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("6. PERFORMANCE METRICS");
  kvRow("WSE", `${data.wse}%`, data.wse >= 60 ? COLORS.green : data.wse >= 35 ? COLORS.amber : COLORS.red);
  kvRow("Reliability", `${data.reliability}%`, COLORS.dark);
  kvRow("Non-Potable Cover", `${data.nonPotableWse}%`);
  y += 3;

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 7: MONTHLY WATER BALANCE
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("7. MONTHLY WATER BALANCE");
  const wbHeaders = ["Month", "Inflow m³", "Demand m³", "Storage m³", "Deficit m³", "Met m³"];
  const wbWidths = [22, 25, 25, 25, 25, 22];
  const wbRows = data.waterBalance.map((r) => [
    r.month,
    r.inflow.toFixed(2),
    r.demand.toFixed(2),
    r.storage.toFixed(2),
    r.deficit.toFixed(2),
    r.met.toFixed(2),
  ]);
  dataTable(wbHeaders, wbRows, wbWidths);

  // ═══════════════════════════════════════════════════════════════════════════
  // SECTION 8: RECHARGE
  // ═══════════════════════════════════════════════════════════════════════════
  sectionTitle("8. GROUNDWATER RECHARGE");
  kvRow("Recharge Score", `${data.rScore}/100`);
  kvRow("Recommended", data.rRec.type);
  kvRow("Priority", data.rRec.priority);
  kvRow("Reasoning", data.rRec.reason);
  if (data.rRec.dim) kvRow("Dimensions", data.rRec.dim);
  y += 3;

  // ── ML PREDICTION ──────────────────────────────────────────────────────────
  if (data.mlPrediction) {
    sectionTitle("9. ML MODEL PREDICTION (RANDOM FOREST + SHAP)");
    if (data.mlPrediction.new) {
      const mlp = data.mlPrediction;
      kvRow("Model", "RandomForest + TreeSHAP (Objectives 1–4)");
      kvRow("ML Harvest Volume", `${mlp.ml_volume_m3} m³/yr`, COLORS.teal);
      kvRow("Physics Harvest (IS:15797)", `${mlp.physics_volume_m3} m³/yr`);
      kvRow("ML − Physics", mlp.delta_pct);
      kvRow("Recommended Structure", mlp.class, COLORS.teal);
      kvRow("Confidence", `${(mlp.confidence * 100).toFixed(0)}%`);
      kvRow("Class Probabilities", mlp.probabilities_str);
      kvRow("Reasoning", mlp.reason);
      y += 2;
      if (mlp.topShap && mlp.topShap.length) {
        setFont(7);
        setColor(COLORS.grey);
        checkPage(5);
        doc.text("Top SHAP contributors to this prediction:", M + 2, y);
        y += 4;
        mlp.topShap.forEach((s, i) => {
          checkPage(5);
          doc.text(`  ${i + 1}. ${s.feature}  ${s.shap >= 0 ? "+" : ""}${s.shap.toFixed(2)} m³`, M + 2, y);
          y += 4;
        });
      }
    } else if (data.mlPrediction.path) {
      kvRow("Predicted Type", data.mlPrediction.class, COLORS.teal);
      kvRow("Confidence", `${(data.mlPrediction.confidence * 100).toFixed(0)}%`);
      kvRow("Reasoning", data.mlPrediction.reason);
      y += 2;
      setFont(7);
      setColor(COLORS.grey);
      data.mlPrediction.path.forEach((p, i) => {
        checkPage(5);
        doc.text(`  ${i + 1}. ${p}`, M + 2, y);
        y += 4;
      });
    }
    y += 3;
  }

  // ── COMPLIANCE SUMMARY ─────────────────────────────────────────────────────
  if (data.compliance) {
    sectionTitle(`${data.mlPrediction ? "10" : "9"}. IS:15797 COMPLIANCE CHECK`);
    kvRow("Overall Status", data.compliance.summary.overall,
      data.compliance.summary.overall === "COMPLIANT" ? COLORS.green :
      data.compliance.summary.overall === "MOSTLY COMPLIANT" ? COLORS.amber : COLORS.red);
    kvRow("Checks Passed", `${data.compliance.summary.pass}/${data.compliance.summary.total}`);
    y += 2;

    const compHeaders = ["Clause", "Check", "Status", "Details"];
    const compWidths = [18, 40, 18, 94];
    const compRows = data.compliance.checks.map((c) => [
      c.clause,
      c.title,
      c.status.toUpperCase(),
      c.message.substring(0, 80),
    ]);
    dataTable(compHeaders, compRows, compWidths);
  }

  // ── FOOTER ─────────────────────────────────────────────────────────────────
  const totalPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    setFont(6);
    setColor(COLORS.grey);
    doc.text(
      `JalSetu AI  |  IS:15797:2008  |  Page ${i}/${totalPages}`,
      M,
      H - 8
    );
    doc.text(
      "Standards: IS:15797:2008, IS:1172, IS:3370, IS:1742, CGWB Guidelines",
      W - M,
      H - 8,
      { align: "right" }
    );
    setDraw(COLORS.teal);
    doc.setLineWidth(0.3);
    doc.line(M, H - 11, W - M, H - 11);
  }

  // ── SAVE ───────────────────────────────────────────────────────────────────
  const filename = `jalsetu-report-${(data.district || "report").toLowerCase().replace(/\s+/g, "-")}-${new Date().toISOString().split("T")[0]}.pdf`;
  doc.save(filename);
  return filename;
}
