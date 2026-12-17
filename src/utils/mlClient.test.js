import { describe, expect, it, vi } from "vitest";
import { buildMlPayload, checkMlHealth, predictHarvest, requestJson } from "./mlClient";
import { SEASONALITY_IDX, SOIL_DATA } from "../constants";

function jsonResponse(status, data) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

describe("buildMlPayload", () => {
  it("uses legacy defaults when seasonality and roof age are omitted", () => {
    const payload = buildMlPayload({
      rainNum: 870,
      totalArea: 100,
      weightedC: 0.8,
      firstFlushPct: 10,
      soilType: "Black Cotton Soil",
      gwDepth: 12,
      slopeNum: 2,
      popNum: 6,
      lpcd: 135,
      dryMos: 8,
      buildingType: "Residential",
      primaryRoofMaterial: "RCC / Concrete (Flat)",
      annualRunoff: 62.6,
    });
    expect(payload.seasonality_index).toBe(SEASONALITY_IDX);
    expect(payload.roof_age_yr).toBe(15);
  });

  it("maps app state to API fields and clamps unsafe values", () => {
    const payload = buildMlPayload({
      rainNum: 870,
      totalArea: 0,
      weightedC: 0.8,
      firstFlushPct: 50,
      soilType: "Black Cotton Soil",
      gwDepth: -2,
      slopeNum: -1,
      popNum: 0,
      lpcd: 135,
      dryMos: 8,
      buildingType: "Residential",
      primaryRoofMaterial: "RCC / Concrete (Flat)",
      annualRunoff: 112.75,
      seasonalityIdx: 0.7942,
      roofAgeYr: 22,
    });

    expect(payload).toMatchObject({
      rainfall_mm: 870,
      seasonality_index: 0.7942,
      total_area_m2: 1,
      runoff_coeff_C: 0.8,
      first_flush_pct: 25,
      soil_k_mmhr: SOIL_DATA["Black Cotton Soil"].k,
      gw_depth_m: 0,
      slope_pct: 0,
      population: 1,
      lpcd: 135,
      dry_months: 8,
      roof_age_yr: 22,
      roof_material: "RCC / Concrete (Flat)",
      soil_type: "Black Cotton Soil",
      building_type: "Residential",
      physics_harvest_m3: 112.75,
    });
  });
});

describe("requestJson", () => {
  it("retries once on 5xx and returns the successful response", async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse(503, { detail: "warming up" }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    const data = await requestJson("http://api.test/predict", {
      method: "POST",
      body: { a: 1 },
      retries: 1,
      retryDelayMs: 1,
      fetchImpl,
    });

    expect(data).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][1].body).toBe(JSON.stringify({ a: 1 }));
  });

  it("does not retry 4xx validation errors and surfaces the detail", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(422, {
        detail: [{ loc: ["body", "roof_material"], msg: "Input should be a valid enum" }],
      })
    );

    await expect(
      requestJson("http://api.test/predict", {
        method: "POST",
        body: {},
        retries: 1,
        retryDelayMs: 1,
        fetchImpl,
      })
    ).rejects.toMatchObject({
      status: 422,
      message: expect.stringContaining("roof_material: Input should be a valid enum"),
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("retries network failures and then succeeds", async () => {
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse(200, { status: "ready" }));

    const data = await requestJson("http://api.test/health", {
      retries: 1,
      retryDelayMs: 1,
      fetchImpl,
    });
    expect(data).toEqual({ status: "ready" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("aborts immediately when the external signal is aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchImpl = vi.fn();

    await expect(
      requestJson("http://api.test/predict", { signal: controller.signal, fetchImpl })
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("aborts an in-flight request when the external signal fires", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        reject(err);
      });
    }));

    const promise = requestJson("http://api.test/predict", {
      signal: controller.signal,
      retries: 1,
      retryDelayMs: 1000,
      fetchImpl,
    });
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("times out a hung request and retries it", async () => {
    const fetchImpl = vi.fn()
      .mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      }))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    const data = await requestJson("http://api.test/predict", {
      timeoutMs: 5,
      retries: 1,
      retryDelayMs: 1,
      fetchImpl,
    });
    expect(data).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("predictHarvest and checkMlHealth", () => {
  it("calls the predict endpoint with POST JSON", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(200, { model_version: "rf-v7" }));
    const result = await predictHarvest({ rainfall_mm: 870 }, {
      apiBase: "https://ml.example.com/api/",
      fetchImpl,
    });
    expect(result.model_version).toBe("rf-v7");
    expect(fetchImpl.mock.calls[0][0]).toBe("https://ml.example.com/api/predict");
    expect(fetchImpl.mock.calls[0][1].method).toBe("POST");
  });

  it("checks health without retries", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(503, { status: "models-unavailable" }));
    await expect(
      checkMlHealth({ apiBase: "http://localhost:8000/api", fetchImpl })
    ).rejects.toMatchObject({ status: 503 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toBe("http://localhost:8000/api/health");
  });
});
