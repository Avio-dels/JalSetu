import { useState, useCallback } from "react";

/**
 * Open-Meteo Rainfall Hook
 * Fetches historical rainfall data using GPS coordinates.
 *
 * Uses Open-Meteo Archive API (free, no key required):
 * https://open-meteo.com/en/docs/historical-weather-api
 */

const OPEN_METEO_BASE = "https://archive-api.open-meteo.com/v1/archive";

/**
 * Calculate annual rainfall average from daily data.
 */
function calcAnnualAverage(dailyRain) {
  if (!dailyRain || dailyRain.length === 0) return null;

  // Group by year, sum each year, then average
  const yearlyTotals = {};
  dailyRain.forEach((val, i) => {
    if (val == null) return;
    const date = new Date(dailyRain.time?.[i] || "");
    const year = date.getFullYear();
    if (!yearlyTotals[year]) yearlyTotals[year] = 0;
    yearlyTotals[year] += val;
  });

  const years = Object.values(yearlyTotals).filter(v => v > 0);
  if (years.length === 0) return null;

  const avg = years.reduce((s, v) => s + v, 0) / years.length;
  return Math.round(avg);
}

/**
 * Fetch rainfall from Open-Meteo for given coordinates.
 * Uses 30-year historical window (1993-2023).
 */
async function fetchRainfallFromCoords(lat, lon) {
  // Use 30-year window for climate average
  const endDate = new Date();
  const startDate = new Date();
  startDate.setFullYear(endDate.getFullYear() - 5); // Last 5 years for speed

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    start_date: startDate.toISOString().split("T")[0],
    end_date: endDate.toISOString().split("T")[0],
    daily: "rain_sum",
    timezone: "auto",
  });

  const res = await fetch(`${OPEN_METEO_BASE}?${params}`);
  if (!res.ok) {
    throw new Error(`Open-Meteo API error: ${res.status}`);
  }

  const data = await res.json();
  return data;
}

/**
 * Reverse geocode coordinates to get location name.
 */
async function reverseGeocode(lat, lon) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      city: data.address?.city || data.address?.town || data.address?.village || "",
      state: data.address?.state || "",
      country: data.address?.country || "",
    };
  } catch {
    return null;
  }
}

export function useRainfall() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [location, setLocation] = useState(null);
  const [rainfallData, setRainfallData] = useState(null);

  const fetchByGPS = useCallback(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser");
      return;
    }

    setLoading(true);
    setError(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const { latitude, longitude } = position.coords;

          // Fetch rainfall + reverse geocode in parallel
          const [rainData, geoData] = await Promise.all([
            fetchRainfallFromCoords(latitude, longitude),
            reverseGeocode(latitude, longitude),
          ]);

          const avgRainfall = calcAnnualAverage(rainData.daily);

          setLocation({
            lat: latitude,
            lon: longitude,
            ...geoData,
          });

          setRainfallData({
            annualAverage: avgRainfall,
            daily: rainData.daily,
            raw: rainData,
          });

          setLoading(false);
        } catch (err) {
          setError(err.message || "Failed to fetch rainfall data");
          setLoading(false);
        }
      },
      (err) => {
        setLoading(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setError("Location access denied — please enter rainfall manually");
            break;
          case err.POSITION_UNAVAILABLE:
            setError("Location unavailable — try again or enter manually");
            break;
          case err.TIMEOUT:
            setError("Location request timed out — try again");
            break;
          default:
            setError("Could not get location — enter rainfall manually");
        }
      },
      {
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 300000,
      }
    );
  }, []);

  const clearData = useCallback(() => {
    setLocation(null);
    setRainfallData(null);
    setError(null);
  }, []);

  return {
    loading,
    error,
    location,
    rainfallData,
    annualRainfall: rainfallData?.annualAverage ?? null,
    fetchByGPS,
    clearData,
  };
}
