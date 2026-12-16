import { useState, useCallback, useRef, useEffect, memo } from "react";
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix Leaflet default marker icon issue in React
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

function DraggableMarker({ position, onDragEnd }) {
  useMapEvents({
    dragend: (e) => {
      const center = e.target.getCenter();
      onDragEnd([center.lat, center.lng]);
    },
  });

  return (
    <Marker
      position={position}
      draggable={true}
      eventHandlers={{
        dragend: (e) => {
          const pos = e.target.getLatLng();
          onDragEnd([pos.lat, pos.lng]);
        },
      }}
    />
  );
}

function MapRecenter({ position }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, 12);
  }, [map, position]);
  return null;
}

function LocationPicker({ onLocationConfirm, isMobile }) {
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState(null);
  const [position, setPosition] = useState(null);
  const [rainfall, setRainfall] = useState(null);
  const [locationName, setLocationName] = useState("");
  const [showMap, setShowMap] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [pincode, setPincode] = useState("");
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeError, setPincodeError] = useState(null);

  // Debounce + cache external calls: dragging fires many events and Nominatim
  // asks for <= 1 request/sec. Results are cached per rounded coordinate pair.
  const fetchCache = useRef(new Map());
  const debounceTimer = useRef(null);
  const requestSeq = useRef(0);

  const loadLocationData = useCallback(async (lat, lon, key, seq) => {
    const today = new Date();
    const start = new Date(today.getTime() - 5 * 365.25 * 24 * 60 * 60 * 1000);
    const iso = (d) => d.toISOString().split("T")[0];
    try {
      const [rainSettled, geoSettled] = await Promise.allSettled([
        fetch(
          `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${iso(start)}&end_date=${iso(today)}&daily=rain_sum&timezone=auto`
        ),
        fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`
        ),
      ]);

      let rain = null;
      if (rainSettled.status === "fulfilled" && rainSettled.value.ok) {
        const rainData = await rainSettled.value.json();
        const daily = rainData?.daily?.rain_sum;
        const dates = rainData?.daily?.time;
        if (daily && dates) {
          const byYear = {};
          for (let i = 0; i < dates.length; i++) {
            const y = dates[i].slice(0, 4);
            byYear[y] = (byYear[y] || 0) + (daily[i] || 0);
          }
          const years = Object.values(byYear).filter(v => v > 0);
          rain = years.length > 0
            ? Math.round(years.reduce((a, b) => a + b, 0) / years.length)
            : 0;
        }
      }

      let name = null;
      if (geoSettled.status === "fulfilled" && geoSettled.value.ok) {
        const geoData = await geoSettled.value.json();
        const a = geoData?.address;
        if (a) {
          name = [a.village || a.town || a.city || a.county, a.state, a.country]
            .filter(Boolean)
            .join(", ");
        }
      }

      if (seq !== requestSeq.current) return; // superseded by a newer request
      if (rain !== null || name !== null) {
        fetchCache.current.set(key, { rainfall: rain, locationName: name });
        if (fetchCache.current.size > 50) {
          fetchCache.current.delete(fetchCache.current.keys().next().value);
        }
      }
      setRainfall(rain);
      if (name !== null) setLocationName(name);
    } catch {
      if (seq === requestSeq.current) setRainfall(null);
    } finally {
      if (seq === requestSeq.current) setFetching(false);
    }
  }, []);

  const fetchLocationData = useCallback((lat, lon, immediate = false) => {
    // Round to 3 decimals (~110 m): dragging within a neighbourhood hits the
    // same cache entry, and Open-Meteo's rainfall grid is much coarser anyway.
    const rlat = Math.round(lat * 1000) / 1000;
    const rlon = Math.round(lon * 1000) / 1000;
    const key = `${rlat},${rlon}`;

    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    setFetching(true);
    const run = () => {
      const cached = fetchCache.current.get(key);
      if (cached) {
        requestSeq.current += 1; // invalidate any request still in flight
        if (cached.rainfall !== null) setRainfall(cached.rainfall);
        if (cached.locationName !== null) setLocationName(cached.locationName);
        setFetching(false);
        return;
      }
      const seq = ++requestSeq.current;
      loadLocationData(rlat, rlon, key, seq);
    };

    if (immediate) run();
    else debounceTimer.current = setTimeout(run, 500);
  }, [loadLocationData]);

  useEffect(() => () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
  }, []);

  const handleGPS = useCallback(() => {
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        setPosition([lat, lon]);
        setShowMap(true);
        setGpsLoading(false);
        fetchLocationData(lat, lon, true);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1) setGpsError("Location access denied. Please allow location access or enter details manually.");
        else if (err.code === 2) setGpsError("Location unavailable. Try again or enter manually.");
        else setGpsError("Location request timed out. Try again.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  }, [fetchLocationData]);

  const handleMapClick = useCallback((latLon) => {
    setPosition(latLon);
    fetchLocationData(latLon[0], latLon[1]);
  }, [fetchLocationData]);

  const handlePincodeLookup = useCallback(async () => {
    const trimmed = pincode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setPincodeError("Please enter a valid 6-digit Indian pincode.");
      return;
    }
    setPincodeLoading(true);
    setPincodeError(null);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${trimmed}`);
      const data = await res.json();
      if (data[0]?.Status === "Success" && data[0]?.PostOffice?.length > 0) {
        const po = data[0].PostOffice[0];
        const district = po.District || po.Name;
        const state = po.State || "";
        const name = `${po.Name}, ${district}, ${state}`;
        setLocationName(name);

        // Use Nominatim to get lat/lon for the district/town
        const q = encodeURIComponent(`${district}, ${state}, India`);
        const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1`);
        const geoData = await geoRes.json();
        if (geoData?.length > 0) {
          const lat = parseFloat(geoData[0].lat);
          const lon = parseFloat(geoData[0].lon);
          setPosition([lat, lon]);
          setShowMap(true);
          fetchLocationData(lat, lon, true);
        } else {
          setPincodeError("Could not find coordinates for this pincode. Try the map instead.");
        }
      } else {
        setPincodeError("Pincode not found. Please check and try again.");
      }
    } catch {
      setPincodeError("Failed to look up pincode. Check your connection.");
    }
    setPincodeLoading(false);
  }, [pincode, fetchLocationData]);

  const handleConfirm = useCallback(() => {
    if (position && rainfall) {
      onLocationConfirm({
        lat: position[0],
        lon: position[1],
        rainfall,
        locationName,
      });
    }
  }, [position, rainfall, locationName, onLocationConfirm]);

  return (
    <div style={{ marginBottom: "1rem" }}>
      {/* GPS Button */}
      {!showMap && (
        <button
          onClick={handleGPS}
          disabled={gpsLoading}
          style={{
            width: "100%", padding: isMobile ? "0.85rem 1rem" : "0.75rem 1.25rem",
            border: "2px dashed #42A5F5", borderRadius: "12px",
            background: gpsLoading ? "#F0F7FF" : "linear-gradient(135deg, #F0F7FF, #E8F4FD)",
            cursor: gpsLoading ? "wait" : "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: "0.6rem",
            fontFamily: "'IBM Plex Mono', monospace", fontSize: isMobile ? "0.8rem" : "0.85rem",
            fontWeight: 600, color: "#0F4C81", transition: "all 0.2s",
          }}
          onMouseEnter={e => { if (!gpsLoading) e.currentTarget.style.borderColor = "#0F4C81"; }}
          onMouseLeave={e => { if (!gpsLoading) e.currentTarget.style.borderColor = "#42A5F5"; }}
        >
          <span style={{ fontSize: "1.2rem" }}>{gpsLoading ? "⏳" : "📍"}</span>
          {gpsLoading ? "Detecting your location..." : "Use My Location"}
        </button>
      )}

      {gpsError && (
        <div style={{
          marginTop: "0.5rem", padding: "0.6rem 0.8rem", borderRadius: "8px",
          background: "#FEF2F2", border: "1px solid #FECACA",
          fontSize: "0.72rem", color: "#991B1B", lineHeight: 1.5,
        }}>
          {gpsError}
        </div>
      )}

      {/* Divider */}
      {!showMap && (
        <div style={{
          display: "flex", alignItems: "center", gap: "0.75rem",
          margin: "0.75rem 0", color: "#94A3B8", fontSize: "0.7rem",
        }}>
          <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
          <span style={{ fontFamily: "'IBM Plex Mono', monospace", whiteSpace: "nowrap" }}>or enter pincode</span>
          <div style={{ flex: 1, height: 1, background: "#E2E8F0" }} />
        </div>
      )}

      {/* Pincode Input */}
      {!showMap && (
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "stretch" }}>
          <input
            type="tel"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="6-digit pincode"
            value={pincode}
            onChange={e => { setPincode(e.target.value.replace(/\D/g, "")); setPincodeError(null); }}
            onKeyDown={e => { if (e.key === "Enter") handlePincodeLookup(); }}
            style={{
              flex: 1, padding: isMobile ? "0.75rem 0.85rem" : "0.65rem 1rem",
              border: "2px solid #E2E8F0", borderRadius: "10px",
              background: "#FAFBFC", fontSize: isMobile ? "0.85rem" : "0.85rem",
              fontFamily: "'IBM Plex Mono', monospace", fontWeight: 500,
              color: "#1E293B", outline: "none", transition: "border-color 0.2s",
              letterSpacing: "0.15em",
            }}
            onFocus={e => e.target.style.borderColor = "#42A5F5"}
            onBlur={e => e.target.style.borderColor = "#E2E8F0"}
          />
          <button
            onClick={handlePincodeLookup}
            disabled={pincodeLoading || pincode.length !== 6}
            style={{
              padding: isMobile ? "0.75rem 1rem" : "0.65rem 1.25rem",
              border: "none", borderRadius: "10px",
              background: pincode.length === 6 && !pincodeLoading
                ? "linear-gradient(135deg, #0F4C81, #1565C0)"
                : "#E2E8F0",
              color: pincode.length === 6 && !pincodeLoading ? "#fff" : "#94A3B8",
              fontSize: "0.78rem", fontWeight: 700,
              fontFamily: "'IBM Plex Mono', monospace",
              cursor: pincode.length === 6 && !pincodeLoading ? "pointer" : "not-allowed",
              transition: "all 0.2s", whiteSpace: "nowrap",
              display: "flex", alignItems: "center", gap: "0.35rem",
            }}
          >
            {pincodeLoading ? (
              <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⏳</span>
            ) : "🔍"}
            {pincodeLoading ? "Looking up..." : "Find"}
          </button>
        </div>
      )}

      {pincodeError && !showMap && (
        <div style={{
          marginTop: "0.4rem", padding: "0.5rem 0.7rem", borderRadius: "8px",
          background: "#FEF2F2", border: "1px solid #FECACA",
          fontSize: "0.7rem", color: "#991B1B", lineHeight: 1.4,
        }}>
          {pincodeError}
        </div>
      )}

      {/* Map + Info */}
      {showMap && position && (
        <div style={{
          borderRadius: "12px", overflow: "hidden",
          border: "1px solid #E2E8F0", boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
        }}>
          {/* Map */}
          <div style={{ height: isMobile ? "200px" : "250px", position: "relative" }}>
            <MapContainer
              center={position}
              zoom={12}
              style={{ height: "100%", width: "100%" }}
              zoomControl={false}
            >
              <TileLayer
                attribution='&copy; <a href="https://osm.org">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <DraggableMarker position={position} onDragEnd={handleMapClick} />
              <MapRecenter position={position} />
            </MapContainer>
            <div style={{
              position: "absolute", top: "8px", right: "8px", zIndex: 1000,
              background: "rgba(255,255,255,0.9)", borderRadius: "6px",
              padding: "0.2rem 0.5rem", fontSize: "0.6rem", color: "#64748B",
              backdropFilter: "blur(4px)",
            }}>
              Drag marker to adjust
            </div>
          </div>

          {/* Info cards */}
          <div style={{ padding: "0.75rem", background: "#fff", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            {locationName && (
              <div style={{
                display: "flex", alignItems: "center", gap: "0.5rem",
                padding: "0.5rem 0.7rem", borderRadius: "8px", background: "#F0F5FA",
              }}>
                <span>📍</span>
                <span style={{ fontSize: "0.75rem", color: "#1E293B", fontWeight: 500 }}>{locationName}</span>
              </div>
            )}

            {fetching ? (
              <div style={{
                padding: "0.5rem 0.7rem", borderRadius: "8px", background: "#F0F5FA",
                fontSize: "0.72rem", color: "#64748B",
                display: "flex", alignItems: "center", gap: "0.4rem",
              }}>
                <span style={{ animation: "spin 1s linear infinite", display: "inline-block" }}>⏳</span>
                Fetching rainfall data...
              </div>
            ) : rainfall ? (
              <div style={{
                display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem",
              }}>
                <div style={{
                  padding: "0.5rem 0.7rem", borderRadius: "8px",
                  background: "linear-gradient(135deg, #E8F4FD, #F0F7FF)",
                  border: "1px solid #BBDEFB",
                }}>
                  <div style={{ fontSize: "0.58rem", color: "#1565C0", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Rainfall</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#0D47A1", fontFamily: "'Barlow Condensed', sans-serif" }}>
                    {rainfall} <span style={{ fontSize: "0.65rem", fontWeight: 400 }}>mm/yr</span>
                  </div>
                </div>
                <div style={{
                  padding: "0.5rem 0.7rem", borderRadius: "8px",
                  background: "linear-gradient(135deg, #E8F5E9, #F1F8E9)",
                  border: "1px solid #C8E6C9",
                }}>
                  <div style={{ fontSize: "0.58rem", color: "#2E7D32", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>5-Year Avg</div>
                  <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1B5E20", fontFamily: "'Barlow Condensed', sans-serif" }}>
                    {rainfall > 1000 ? "High" : rainfall > 600 ? "Moderate" : rainfall > 300 ? "Low" : "Very Low"}
                  </div>
                </div>
              </div>
            ) : null}

            <button
              onClick={handleConfirm}
              disabled={!rainfall || fetching}
              style={{
                width: "100%", padding: "0.65rem", border: "none", borderRadius: "10px",
                background: rainfall && !fetching
                  ? "linear-gradient(135deg, #0F4C81, #1565C0)"
                  : "#E2E8F0",
                color: rainfall && !fetching ? "#fff" : "#94A3B8",
                fontSize: "0.8rem", fontWeight: 700, cursor: rainfall && !fetching ? "pointer" : "not-allowed",
                fontFamily: "'IBM Plex Mono', monospace", transition: "all 0.2s",
              }}
            >
              {fetching ? "Loading..." : "✓ Use This Location"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(LocationPicker);
