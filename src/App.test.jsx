// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App";

const { generatePDFReport } = vi.hoisted(() => ({ generatePDFReport: vi.fn() }));

vi.mock("./components/LocationPicker", () => ({ default: () => null }));
vi.mock("./utils/generatePDF", () => ({ generatePDFReport }));

const PREDICTION = {
  model_version: "rf-v7",
  input: {
    rainfall_mm: 870,
    soil_type: "Black Cotton Soil",
    soil_k_mmhr: 0.05,
    gw_depth_m: 12,
    slope_pct: 2,
    population: 6,
    lpcd: 135,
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
    ],
  },
};

function mockJsonResponse(status, data) {
  return { ok: status >= 200 && status < 300, status, json: async () => data };
}

function stubFetch(predictResponse) {
  const fetchMock = vi.fn(async (url) => {
    if (String(url).endsWith("/health")) {
      return mockJsonResponse(200, { status: "ready" });
    }
    if (String(url).endsWith("/predict")) {
      return typeof predictResponse === "function" ? predictResponse() : predictResponse;
    }
    return mockJsonResponse(404, { detail: "not found" });
  });
  globalThis.fetch = fetchMock;
  return fetchMock;
}

async function goToStep4() {
  fireEvent.click(screen.getByRole("button", { name: /Next: Roof Blocks/i }));
  expect(await screen.findByText("Roof Catchment Blocks")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Next: Demand/i }));
  expect(await screen.findByText("Water Demand Assessment")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Next: Subsurface/i }));
  expect(await screen.findByText("Subsurface Conditions")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /Assessment Complete/i }));
}

describe("App smoke flow", () => {
  beforeEach(() => {
    localStorage.clear();
    generatePDFReport.mockClear();
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1280 });
    globalThis.requestAnimationFrame = window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 0);
    globalThis.cancelAnimationFrame = window.cancelAnimationFrame = (id) => clearTimeout(id);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("walks through all 4 steps, shows the ML tab and exports the PDF", async () => {
    const fetchMock = stubFetch(mockJsonResponse(200, PREDICTION));

    render(<App />);
    expect(screen.getByText(/Where is your building\?/i)).toBeTruthy();
    expect(await screen.findByLabelText("AI service status: AI Online")).toBeTruthy();

    await goToStep4();

    // Results dashboard tabs are present
    for (const label of ["Overview", "Charts", "Design", "Recharge", "ML Analysis", "Summary", "References"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }

    fireEvent.click(screen.getByRole("button", { name: "ML Analysis" }));
    expect(await screen.findByText("AI Analysis · In Plain English", {}, { timeout: 3000 })).toBeTruthy();
    expect(screen.getByText(/41\.2 m³/)).toBeTruthy();
    expect(screen.getAllByText(/Percolation Pit/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /PDF/i }));
    await waitFor(() => expect(generatePDFReport).toHaveBeenCalledTimes(1));
    const report = generatePDFReport.mock.calls[0][0];
    expect(report.district).toBe("Amravati");
    expect(report.mlPrediction.new).toBe(true);
    expect(report.mlPrediction.ml_volume_m3).toBe("41.2");
    expect(report.mlPrediction.class).toBe("percolation pit");
    expect(report.roofAgeYr).toBe(15);

    const predictCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/predict"));
    expect(predictCall).toBeTruthy();
    const sent = JSON.parse(predictCall[1].body);
    expect(sent.seasonality_index).toBeCloseTo(0.7942, 4); // Amravati observed mean
    expect(sent.roof_age_yr).toBe(15);
  }, 15000);

  it("sends the user-entered roof age to the ML API", async () => {
    const fetchMock = stubFetch(mockJsonResponse(200, PREDICTION));

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Next: Roof Blocks/i }));
    expect(await screen.findByText("Roof Catchment Blocks")).toBeTruthy();

    const roofAgeInput = screen.getByPlaceholderText("e.g. 20");
    fireEvent.change(roofAgeInput, { target: { value: "28" } });
    fireEvent.click(screen.getByRole("button", { name: /Next: Demand/i }));
    expect(await screen.findByText("Water Demand Assessment")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Next: Subsurface/i }));
    expect(await screen.findByText("Subsurface Conditions")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Assessment Complete/i }));

    await waitFor(() => {
      const predictCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith("/predict"));
      expect(predictCall).toBeTruthy();
      const sent = JSON.parse(predictCall[1].body);
      expect(sent.roof_age_yr).toBe(28);
      expect(sent.seasonality_index).toBeCloseTo(0.7942, 4);
    }, { timeout: 3000 });
  }, 15000);

  it("shows a friendly ML error when the API rejects the request", async () => {
    const fetchMock = stubFetch(
      mockJsonResponse(422, { detail: [{ loc: ["body", "roof_material"], msg: "Invalid enum value" }] })
    );

    render(<App />);
    await goToStep4();
    fireEvent.click(screen.getByRole("button", { name: "ML Analysis" }));

    expect(
      await screen.findByText("AI analysis isn't available right now", {}, { timeout: 3000 })
    ).toBeTruthy();
    expect(screen.getByText(/roof_material: Invalid enum value/)).toBeTruthy();
    expect(await screen.findByLabelText("AI service status: AI Online")).toBeTruthy();

    const predictCalls = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/predict"));
    expect(predictCalls).toHaveLength(1); // 4xx errors are not retried
  }, 15000);
});
