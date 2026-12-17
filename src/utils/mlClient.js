// ─── ML API CLIENT ────────────────────────────────────────────────────────────
// Small fetch wrapper around the FastAPI ML service:
//   - builds the prediction payload from app state
//   - aborts in-flight requests (caller passes an AbortSignal)
//   - applies a per-attempt timeout
//   - retries once with backoff on network errors, 429 and 5xx
//   - never retries validation errors (4xx)
import { ML_API, SEASONALITY_IDX, SOIL_DATA } from "../constants";

export const DEFAULT_TIMEOUT_MS = 15000;
export const DEFAULT_RETRY_DELAY_MS = 500;

function abortError() {
  const err = new Error("Request aborted");
  err.name = "AbortError";
  return err;
}

function formatErrorDetail(detail) {
  if (!detail) return "";
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map(d => {
        const loc = Array.isArray(d?.loc) ? d.loc.filter(p => p !== "body").join(".") : "";
        return loc ? `${loc}: ${d?.msg || "invalid value"}` : d?.msg || "invalid value";
      })
      .join("; ");
  }
  try { return JSON.stringify(detail); } catch { return String(detail); }
}

export function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function requestJson(url, options = {}) {
  const {
    method = "GET",
    body,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = 1,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    fetchImpl = (...args) => fetch(...args),
  } = options;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw abortError();

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        method,
        headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (!response.ok) {
        let detail = "";
        try {
          const data = await response.json();
          detail = formatErrorDetail(data?.detail ?? data);
        } catch {}
        const err = new Error(
          detail ? `Server responded ${response.status}: ${detail}` : `Server responded ${response.status}`
        );
        err.status = response.status;
        err.retryable = response.status === 429 || response.status >= 500;
        throw err;
      }

      return await response.json();
    } catch (err) {
      if (signal?.aborted) throw abortError();

      let error = err;
      if (error?.name === "AbortError") {
        // Only reached here when our own timeout fired (external abort is handled above).
        error = new Error("The AI service took too long to respond.");
        error.name = "TimeoutError";
        error.retryable = true;
      } else if (error?.status === undefined) {
        error = error instanceof Error ? error : new Error(String(error));
        error.retryable = true;
      }

      lastError = error;
      if (!error.retryable || attempt >= retries) throw error;
      await delay(retryDelayMs * (attempt + 1), signal);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
  throw lastError;
}

function normalizeBase(apiBase) {
  return String(apiBase || ML_API).replace(/\/+$/, "");
}

export function predictHarvest(payload, { apiBase = ML_API, ...options } = {}) {
  return requestJson(`${normalizeBase(apiBase)}/predict`, {
    method: "POST",
    body: payload,
    ...options,
  });
}

export function checkMlHealth({ apiBase = ML_API, ...options } = {}) {
  return requestJson(`${normalizeBase(apiBase)}/health`, {
    method: "GET",
    retries: 0,
    timeoutMs: 6000,
    ...options,
  });
}

export function buildMlPayload({
  rainNum,
  totalArea,
  weightedC,
  firstFlushPct,
  soilType,
  gwDepth,
  slopeNum,
  popNum,
  lpcd,
  dryMos,
  buildingType,
  primaryRoofMaterial,
  annualRunoff,
  seasonalityIdx = SEASONALITY_IDX,
  roofAgeYr = 15,
}) {
  return {
    rainfall_mm:        rainNum,
    seasonality_index:  seasonalityIdx,
    total_area_m2:      Math.max(totalArea, 1),
    runoff_coeff_C:     weightedC,
    first_flush_pct:    Math.min(Math.max(firstFlushPct, 0), 25),
    soil_k_mmhr:        SOIL_DATA[soilType]?.k ?? 0.05,
    gw_depth_m:         Math.max(gwDepth, 0),
    slope_pct:          Math.max(slopeNum, 0),
    population:         Math.max(popNum, 1),
    lpcd,
    dry_months:         dryMos,
    roof_age_yr:        roofAgeYr,
    roof_material:      primaryRoofMaterial,
    soil_type:          soilType,
    building_type:      buildingType,
    physics_harvest_m3: annualRunoff,
  };
}
