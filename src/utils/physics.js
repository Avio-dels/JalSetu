// ─── CALCULATION ENGINE ───────────────────────────────────────────────────────
// Pure functions (no React) so they are easy to test and reuse.
import { RUNOFF_COEFFICIENTS, MONTHLY_DIST, SOIL_DATA } from "../constants";

export function calcMultiBlockRunoff(blocks, rain, ffFactor) {
  return blocks.reduce((sum, b) => {
    const area  = Math.max((parseFloat(b.length) || 0) * (parseFloat(b.width) || 0), 0);
    const coeff = RUNOFF_COEFFICIENTS[b.roofType]?.C || 0.80;
    return sum + (rain * area * coeff * (1 - ffFactor)) / 1000;
  }, 0);
}

export function calcMonthlyRunoff(rain, area, coeff, ffFactor, monthlyDist = MONTHLY_DIST) {
  const rows = monthlyDist.map(({ month, share }) => {
    const monthRain = rain * share;
    const rawRunoff = monthRain * area * coeff / 1000;
    const ff = share > 0.02 ? ffFactor : 0;
    return { month, rainfall: +monthRain.toFixed(1), runoff: +(rawRunoff * (1 - ff)).toFixed(3) };
  });
  const annualRunoff = rain * area * coeff * (1 - ffFactor) / 1000;
  const sumFirst11 = rows.slice(0, 11).reduce((s, r) => s + r.runoff, 0);
  rows[11].runoff = +Math.max(annualRunoff - sumFirst11, 0).toFixed(3);
  return rows;
}

export function calcWaterBalance(monthlyRunoff, dailyDemand, tankCap) {
  let storage = 0;
  return monthlyRunoff.map(({ month, runoff }) => {
    const demand    = +(dailyDemand * 30.44).toFixed(3);
    const available = storage + runoff;
    const met       = +Math.min(demand, available).toFixed(3);
    const deficit   = +Math.max(demand - available, 0).toFixed(3);
    storage         = +Math.min(Math.max(available - demand, 0), tankCap).toFixed(3);
    return { month, inflow: +runoff.toFixed(2), demand: +demand.toFixed(2), storage, deficit, met };
  });
}

export function calcWSE(wb) {
  const totalMet    = wb.reduce((s, m) => s + m.met, 0);
  const totalDemand = wb.reduce((s, m) => s + m.demand, 0);
  return totalDemand > 0 ? +((totalMet / totalDemand) * 100).toFixed(1) : 0;
}

export function calcReliability(wb) {
  const daysMet = wb.reduce((s, m) =>
    s + (m.deficit === 0 ? 30.44 : (m.met / (m.demand || 1)) * 30.44), 0);
  return +Math.min((daysMet / 365) * 100, 100).toFixed(1);
}

export function calcRatioTank(annualRunoff, annualDemand) {
  if (!annualDemand || annualDemand <= 0) return Math.max(Math.round(annualRunoff * 0.3 / 5) * 5, 5);
  const r = annualRunoff / annualDemand;
  let s;
  if (r >= 2)        s = Math.round(annualDemand * 0.15 / 5) * 5;
  else if (r >= 1)   s = Math.round(annualDemand * 0.25 / 5) * 5;
  else if (r >= 0.5) s = Math.round(annualRunoff * 0.30 / 5) * 5;
  else               s = Math.round(annualRunoff * 0.50 / 5) * 5;
  return Math.max(s, 5);
}

export function calcDryPeriodTank(pop, lpcd, dryMonths) {
  return Math.max(Math.round((dryMonths * 30.44 * pop * lpcd * 0.001 * 0.4) / 5) * 5, 5);
}

export function calcPeakFlow(area, coeff, rain) {
  const I_hr = (rain * 0.260) / 30;
  return +(coeff * I_hr * (area / 10000) / 36).toFixed(5);
}

export function calcPipeDia(peakFlow_m3s) {
  const n = 0.010;
  for (const d of [75, 100, 110, 150, 200, 250]) {
    const R = (d / 1000) / 4;
    const V = (1 / n) * Math.pow(R, 2/3) * Math.pow(0.01, 0.5);
    const Q = (Math.PI / 4) * Math.pow(d / 1000, 2) * V * 0.5;
    if (Q >= peakFlow_m3s) return d;
  }
  return 250;
}

export function calcRechargeScore(gwDepth, soilKey, slope, rain) {
  let s = 0;
  if (gwDepth > 20) s += 30; else if (gwDepth > 10) s += 20; else if (gwDepth > 5) s += 10; else s += 5;
  const k = SOIL_DATA[soilKey]?.k || 1;
  if (k > 5) s += 30; else if (k > 1) s += 20; else if (k > 0.1) s += 10; else s += 3;
  if (rain > 800) s += 25; else if (rain > 500) s += 15; else s += 5;
  if (slope < 2) s += 15; else if (slope < 5) s += 10; else if (slope < 10) s += 5;
  return Math.min(s, 100);
}

export function calcRechargeRec(score, gwDepth, soilKey, slope) {
  const k = SOIL_DATA[soilKey]?.k || 1;
  if (gwDepth < 5)  return { type: "Recharge Shaft",         priority: "HIGH",    reason: "Shallow water table — shaft recharge most effective", dim: "Dia: 0.5m, Depth: 3–5m, Gravel fill: 2m" };
  if (k < 0.1)      return { type: "Storage Tank Only",      priority: "STORAGE", reason: "Very low permeability — recharge not viable",          dim: "No recharge structure required" };
  if (slope > 10)   return { type: "Recharge Trench",        priority: "MEDIUM",  reason: "High slope — trench along contour captures runoff",     dim: "Width: 0.6m, Depth: 1m, Length: 3–5m" };
  if (score >= 70)  return { type: "Recharge Pit + Storage", priority: "HIGH",    reason: "Excellent — dual system maximises groundwater recharge", dim: "Pit: 1.5×1.5×2m deep, Gravel fill: 1.2m" };
  if (score >= 40)  return { type: "Recharge Pit",           priority: "MEDIUM",  reason: "Moderate suitability — pit recharge recommended",       dim: "1×1×1.5m deep, Gravel fill: 1m" };
  return              { type: "Storage Tank",                priority: "STORAGE", reason: "Poor recharge conditions — prioritise storage",          dim: "No recharge structure recommended" };
}

export function calcDesignParams(totalArea, tankSize, weightedC, rain) {
  const firstFlushVol = +(totalArea / 40).toFixed(1);
  const x = Math.cbrt(Math.max(tankSize, 1) / 3);
  const tankL = +(2 * x).toFixed(1), tankB = +(x).toFixed(1), tankD = +(1.5 * x).toFixed(1);
  const filterArea = +(Math.max(totalArea / 50, 0.5)).toFixed(2);
  const filterDia  = +(Math.sqrt(filterArea / Math.PI) * 2).toFixed(2);
  const peakFlow   = calcPeakFlow(totalArea, weightedC, rain);
  const pipeDia    = calcPipeDia(peakFlow);
  const R          = (pipeDia / 1000) / 4;
  const velocity   = +((1 / 0.010) * Math.pow(R, 2/3) * Math.pow(0.01, 0.5)).toFixed(2);
  return { firstFlushVol, tankL, tankB, tankD, filterArea, filterDia, peakFlow, pipeDia, velocity };
}
