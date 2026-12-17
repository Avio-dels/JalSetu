import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import MlPanel from "./MlPanel";

const SAMPLE_ML = {
  model_version: "rf-v7",
  input: {
    rainfall_mm: 870,
    soil_type: "Black Cotton Soil",
    soil_k_mmhr: 0.05,
    gw_depth_m: 12,
    slope_pct: 2,
    population: 6,
    lpcd: 135,
    seasonality_index: 0.7942,
    roof_age_yr: 15,
  },
  ml_prediction: { harvest_volume_m3: 41.2 },
  structure: {
    label: "percolation_pit",
    confidence: 0.91,
    probabilities: {
      percolation_pit: 0.91,
      storage_tank: 0.07,
      recharge_trench: 0.02,
    },
  },
  physics: {
    harvest_volume_m3: 43.2,
    delta_ml_vs_physics_m3: -2.0,
    delta_pct: -4.63,
  },
  explanation: {
    volume_waterfall: [
      { feature: "physics_harvest_m3", value: 43.2, shap_value: 40.1 },
      { feature: "seasonality_index", value: 0.71, shap_value: 2.1 },
      { feature: "roof_age_yr", value: 15, shap_value: -1.2 },
      { feature: "soil_k_mmhr", value: 0.05, shap_value: 0.4 },
    ],
  },
};

describe("MlPanel", () => {
  it("renders a plain-language summary, structure rationale and friendly SHAP labels", () => {
    const html = renderToStaticMarkup(<MlPanel ml={SAMPLE_ML} isMobile={false} district="Amravati" />);

    expect(html).toContain("AI Analysis · In Plain English");
    expect(html).toContain("41.2 m³");
    expect(html).toContain("41,200 litres");
    expect(html).toContain("Percolation Pit");
    expect(html).toContain("Very confident");
    expect(html).toContain("Standard formula estimate");
    expect(html).toContain("Monsoon concentration");
    expect(html).toContain("Roof age");
    expect(html).toContain("Soil absorption rate");
    expect(html).toContain("How reliable is this?");
    expect(html).toContain("Technical details for engineers");
    expect(html).toContain("Amravati&#x27;s monsoon pattern (79% of rain in the 3 wettest months) and a 15-year-old roof");
  });

  it("renders a friendly loading state", () => {
    const html = renderToStaticMarkup(<MlPanel ml={null} loading error={null} isMobile={false} />);
    expect(html).toContain("AI is analysing your site");
  });

  it("renders an offline error state with technical details collapsed", () => {
    const html = renderToStaticMarkup(
      <MlPanel
        ml={null}
        loading={false}
        error="Server responded 503: models unavailable"
        status="offline"
        isMobile={false}
        district="Pune"
      />
    );
    expect(html).toContain("AI service is offline");
    expect(html).toContain("Pune");
    expect(html).toContain("Technical details");
    expect(html).toContain("Server responded 503");
  });

  it("asks the user to finish the steps when there is no result yet", () => {
    const html = renderToStaticMarkup(<MlPanel ml={null} loading={false} error={null} isMobile={false} />);
    expect(html).toContain("Complete all 4 steps");
  });
});
