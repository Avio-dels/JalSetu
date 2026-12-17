import { describe, expect, it } from "vitest";
import {
  calcMultiBlockRunoff,
  calcMonthlyRunoff,
  calcWaterBalance,
  calcWSE,
  calcReliability,
  calcRatioTank,
  calcDryPeriodTank,
  calcPeakFlow,
  calcPipeDia,
  calcRechargeScore,
  calcRechargeRec,
  calcDesignParams,
} from "./physics";
import {
  MONTHLY_DIST,
  MONTHLY_DIST_BY_REGION,
  SEASONALITY_IDX,
  getMonthlyDist,
  getSeasonalityIndex,
} from "../constants";

describe("calcMultiBlockRunoff", () => {
  it("sums runoff across blocks with material coefficients and first-flush loss", () => {
    const blocks = [
      { length: 10, width: 10, roofType: "RCC / Concrete (Flat)" },   // C=0.80, 100 m²
      { length: 5, width: 10, roofType: "Metal Sheet / GI" },         // C=0.90, 50 m²
    ];
    // rain=1000, ff=0.10 → (1000*100*0.8 + 1000*50*0.9) * 0.9 / 1000 = 112.5
    expect(calcMultiBlockRunoff(blocks, 1000, 0.1)).toBeCloseTo(112.5, 6);
  });

  it("treats invalid dimensions as zero area and falls back to C=0.80", () => {
    const blocks = [
      { length: "abc", width: 10, roofType: "RCC / Concrete (Flat)" },
      { length: 10, width: 10, roofType: "Unknown Roof" },
    ];
    // 1000 * 100 * 0.80 / 1000 = 80
    expect(calcMultiBlockRunoff(blocks, 1000, 0)).toBeCloseTo(80, 6);
  });
});

describe("district rainfall profiles", () => {
  it("maps districts to regional monthly distributions that sum to 1", () => {
    for (const dist of Object.values(MONTHLY_DIST_BY_REGION)) {
      expect(dist).toHaveLength(12);
      const total = dist.reduce((s, row) => s + row.share, 0);
      expect(total).toBeCloseTo(1, 6);
    }
    expect(getMonthlyDist("Amravati")).toEqual(MONTHLY_DIST);
    expect(getMonthlyDist("Pune")).toEqual(MONTHLY_DIST_BY_REGION.west_maharashtra);
    expect(getMonthlyDist("Pune")).not.toEqual(MONTHLY_DIST);
    expect(getMonthlyDist("Unknown District")).toEqual(MONTHLY_DIST);
  });

  it("uses observed district seasonality with a fallback for custom sites", () => {
    expect(getSeasonalityIndex("Amravati")).toBeCloseTo(0.7942, 4);
    expect(getSeasonalityIndex("Pune")).toBeCloseTo(0.7262, 4);
    expect(getSeasonalityIndex("Custom")).toBe(SEASONALITY_IDX);
    expect(getSeasonalityIndex("Unknown District")).toBe(SEASONALITY_IDX);
  });

  it("calcMonthlyRunoff accepts a district-specific distribution", () => {
    const rows = calcMonthlyRunoff(870, 180, 0.8, 0.1, getMonthlyDist("Pune"));
    expect(rows).toHaveLength(12);
    const annual = 870 * 180 * 0.8 * 0.9 / 1000;
    const sum = rows.reduce((s, r) => s + r.runoff, 0);
    expect(sum).toBeCloseTo(annual, 1);
    // Pune's west-Maharashtra regime puts more rain in June than Marathwada's.
    const puneJune = rows.find(r => r.month === "Jun").runoff;
    const marathwadaJune = calcMonthlyRunoff(870, 180, 0.8, 0.1).find(r => r.month === "Jun").runoff;
    expect(puneJune).toBeGreaterThan(marathwadaJune);
  });
});

describe("calcMonthlyRunoff", () => {
  it("returns 12 months whose runoff sums to the annual total", () => {
    const rows = calcMonthlyRunoff(870, 180, 0.8, 0.1);
    expect(rows).toHaveLength(12);
    expect(rows.map(r => r.month)).toEqual([
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ]);
    const annual = 870 * 180 * 0.8 * 0.9 / 1000;
    const sum = rows.reduce((s, r) => s + r.runoff, 0);
    expect(sum).toBeCloseTo(annual, 1);
    expect(rows[11].runoff).toBeGreaterThanOrEqual(0);
  });
});

describe("water balance, WSE and reliability", () => {
  const monthly = calcMonthlyRunoff(1000, 100, 0.8, 0.1); // 72 m³/yr
  const balance = calcWaterBalance(monthly, 0.1, 10);      // 0.1 m³/day demand

  it("never exceeds tank capacity or goes negative", () => {
    for (const row of balance) {
      expect(row.storage).toBeGreaterThanOrEqual(0);
      expect(row.storage).toBeLessThanOrEqual(10);
      expect(row.deficit).toBeGreaterThanOrEqual(0);
      expect(row.met).toBeGreaterThanOrEqual(0);
    }
  });

  it("keeps WSE and reliability within 0–100", () => {
    const wse = calcWSE(balance);
    const reliability = calcReliability(balance);
    expect(wse).toBeGreaterThanOrEqual(0);
    expect(wse).toBeLessThanOrEqual(100);
    expect(reliability).toBeGreaterThanOrEqual(0);
    expect(reliability).toBeLessThanOrEqual(100);
  });

  it("returns 0 when demand is zero", () => {
    const zeroDemand = calcWaterBalance(monthly, 0, 10);
    expect(calcWSE(zeroDemand)).toBe(0);
  });
});

describe("tank sizing", () => {
  it("applies the minimum 5 m³ for ratio and dry-period methods", () => {
    expect(calcRatioTank(0, 0)).toBe(5);
    expect(calcRatioTank(1, 100)).toBe(5);
    expect(calcDryPeriodTank(0, 135, 0)).toBe(5);
  });

  it("sizes a larger tank when runoff exceeds demand", () => {
    const tank = calcRatioTank(300, 100); // ratio >= 2 → 15% of demand = 15
    expect(tank).toBe(15);
  });

  it("sizes dry-period tank from population, LPCD and dry months", () => {
    const tank = calcDryPeriodTank(6, 135, 8);
    expect(tank).toBeGreaterThanOrEqual(5);
    expect(tank % 5).toBe(0);
  });
});

describe("hydraulics and recharge", () => {
  it("calculates peak flow and selects a sufficient downpipe", () => {
    const q = calcPeakFlow(180, 0.8, 870);
    expect(q).toBeGreaterThan(0);
    const dia = calcPipeDia(q);
    expect([75, 100, 110, 150, 200, 250]).toContain(dia);
    expect(calcPipeDia(10)).toBe(250);
  });

  it("scores recharge suitability and returns CGWB recommendations", () => {
    const good = calcRechargeScore(25, "Sandy (Very High)", 1, 1000);
    const poor = calcRechargeScore(3, "Clay (Low)", 15, 300);
    expect(good).toBeGreaterThan(poor);
    expect(good).toBeLessThanOrEqual(100);

    expect(calcRechargeRec(0, 3, "Sandy (Very High)", 1).type).toBe("Recharge Shaft");
    expect(calcRechargeRec(0, 15, "Clay (Low)", 1).type).toBe("Storage Tank Only");
    expect(calcRechargeRec(0, 15, "Laterite", 12).type).toBe("Recharge Trench");
    expect(calcRechargeRec(80, 15, "Laterite", 2).type).toBe("Recharge Pit + Storage");
    expect(calcRechargeRec(50, 15, "Laterite", 2).type).toBe("Recharge Pit");
    expect(calcRechargeRec(20, 15, "Laterite", 2).type).toBe("Storage Tank");
  });

  it("computes design parameters with sane dimensions", () => {
    const dp = calcDesignParams(180, 20, 0.8, 870);
    expect(dp.firstFlushVol).toBeCloseTo(4.5, 1);
    expect(dp.tankL).toBeGreaterThan(0);
    expect(dp.filterArea).toBeGreaterThanOrEqual(0.5);
    expect(dp.filterDia).toBeGreaterThan(0);
    expect(dp.pipeDia).toBeGreaterThanOrEqual(75);
    expect(dp.velocity).toBeGreaterThan(0);
  });
});
