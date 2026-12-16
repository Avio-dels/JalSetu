import { memo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, ReferenceLine, CartesianGrid,
} from "recharts";
import { C } from "../constants";
import { SecTitle } from "./ui";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: C.pureWhite, border: `1px solid ${C.lightBorder}`, borderRadius: "10px",
      padding: "0.8rem 1rem", boxShadow: C.shadowLg,
      fontFamily: "'IBM Plex Mono', monospace",
    }}>
      <div style={{
        fontSize: "0.7rem", color: C.structGrey, marginBottom: "0.4rem", fontWeight: 700,
        textTransform: "uppercase", letterSpacing: "0.06em",
      }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{
          fontSize: "0.8rem", color: p.color, display: "flex", justifyContent: "space-between",
          gap: "1.5rem", padding: "0.15rem 0", borderBottom: payload.length > 1 ? `1px solid ${C.lightBorder}` : "none",
        }}>
          <span style={{ color: C.structGrey }}>{p.name}</span>
          <strong>{p.value} m³</strong>
        </div>
      ))}
    </div>
  );
}

/**
 * Monthly runoff + water balance charts and the monthly balance table.
 * Loaded on demand (React.lazy) so recharts stays out of the initial bundle.
 */
function MonthlyCharts({ monthlyRunoff, waterBalance, isMobile }) {
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: isMobile ? "0.75rem" : "1rem", marginBottom: isMobile ? "0.75rem" : "1rem" }}>
        <div style={{
          background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
          borderRadius: "14px", padding: isMobile ? "0.85rem" : "1.25rem", boxShadow: C.shadowSm,
        }}>
          <SecTitle>Monthly Runoff — After First-Flush (m³)</SecTitle>
          <ResponsiveContainer width="100%" height={isMobile ? 180 : 200}>
            <BarChart data={monthlyRunoff} margin={{ top: 5, right: 5, bottom: 0, left: isMobile ? -18 : -14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} vertical={false} />
              <XAxis dataKey="month" tick={{ fill: C.structGrey, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: C.structGrey, fontSize: 9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="runoff" name="Runoff" fill={C.rainfallBlue} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{
          background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
          borderRadius: "14px", padding: isMobile ? "0.85rem" : "1.25rem", boxShadow: C.shadowSm,
        }}>
          <SecTitle>Water Balance — WSE Model (m³)</SecTitle>
          <ResponsiveContainer width="100%" height={isMobile ? 180 : 200}>
            <LineChart data={waterBalance} margin={{ top: 5, right: 5, bottom: 0, left: isMobile ? -18 : -14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} />
              <XAxis dataKey="month" tick={{ fill: C.structGrey, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: C.structGrey, fontSize: 9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={0} stroke={C.lightBorder} />
              <Line type="monotone" dataKey="inflow" name="Inflow" stroke={C.rainfallBlue} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="demand" name="Demand" stroke={C.soilAmber} strokeWidth={2} dot={false} strokeDasharray="5 3" />
              <Line type="monotone" dataKey="storage" name="Storage" stroke={C.rechargeGreen} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="deficit" name="Deficit" stroke={C.overflowRed} strokeWidth={1.5} dot={false} strokeDasharray="3 2" />
            </LineChart>
          </ResponsiveContainer>
          <div style={{
            display: "flex", gap: "1.2rem", marginTop: "0.6rem", paddingTop: "0.6rem",
            borderTop: `1px solid ${C.lightBorder}`, flexWrap: "wrap",
          }}>
            {[["Inflow", C.rainfallBlue], ["Demand", C.soilAmber], ["Storage", C.rechargeGreen], ["Deficit", C.overflowRed]].map(([l, col]) => (
              <div key={l} style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.68rem", color: C.structGrey }}>
                <div style={{ width: "16px", height: "3px", background: col, borderRadius: "2px" }} />{l}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{
        background: C.pureWhite, border: `1px solid ${C.lightBorder}`,
        borderRadius: "14px", overflow: "hidden", boxShadow: C.shadowSm,
      }}>
        <div style={{ padding: isMobile ? "0.75rem 0.85rem" : "1rem 1.25rem", borderBottom: `1px solid ${C.lightBorder}` }}>
          <SecTitle color={C.hydroBlue}>Monthly Water Balance Table</SecTitle>
        </div>
        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: isMobile ? "0.65rem" : "0.73rem", fontFamily: "'IBM Plex Mono', monospace", minWidth: isMobile ? "500px" : undefined }}>
            <thead>
              <tr style={{ background: C.panelGrey }}>
                {["Month", "Inflow m³", "Demand m³", "Storage m³", "Deficit m³", "Met m³"].map(h => (
                  <th key={h} style={{
                    padding: isMobile ? "0.5rem 0.6rem" : "0.6rem 0.9rem", textAlign: "right", color: C.structGrey,
                    fontSize: isMobile ? "0.58rem" : "0.63rem", fontWeight: 700, letterSpacing: "0.06em",
                    whiteSpace: "nowrap", textTransform: "uppercase",
                    borderBottom: `2px solid ${C.lightBorder}`,
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {waterBalance.map((row, i) => (
                <tr key={row.month} style={{
                  background: i % 2 === 0 ? C.pureWhite : C.panelGrey,
                  transition: "background 0.15s ease",
                }}>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", color: C.graphite, fontWeight: 700 }}>{row.month}</td>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", textAlign: "right", color: C.rainfallBlue, fontWeight: 600 }}>{row.inflow}</td>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", textAlign: "right", color: C.soilAmber, fontWeight: 600 }}>{row.demand}</td>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", textAlign: "right", color: C.rechargeGreen, fontWeight: 600 }}>{row.storage}</td>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", textAlign: "right", color: row.deficit > 0 ? C.overflowRed : C.structGrey, fontWeight: 600 }}>{row.deficit}</td>
                  <td style={{ padding: isMobile ? "0.4rem 0.6rem" : "0.5rem 0.9rem", textAlign: "right", color: C.hydroBlue, fontWeight: 600 }}>{row.met}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

export default memo(MonthlyCharts);
