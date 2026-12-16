import { memo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  LineChart, Line, ReferenceLine, CartesianGrid,
} from "recharts";

// Local palette (keeps this lazy chunk self-contained).
const C = {
  hydroBlue:    "#0F4C81",
  aquiferTeal:  "#00A6A6",
  rainfallBlue: "#42A5F5",
  pureWhite:    "#FFFFFF",
  panelGrey:    "#F4F7FB",
  structGrey:   "#64748B",
  graphite:     "#1E293B",
  rechargeGreen:"#2E7D32",
  soilAmber:    "#D97706",
  overflowRed:  "#C62828",
  lightBorder:  "#E2E8F0",
};

function SecTitle({ children, color = C.aquiferTeal }) {
  return (
    <div style={{ fontSize:"0.65rem", color, letterSpacing:"0.1em", textTransform:"uppercase", fontWeight:700, marginBottom:"1rem", display:"flex", alignItems:"center", gap:"0.5rem" }}>
      <div style={{ width:"14px", height:"2.5px", background:color, borderRadius:"1px", flexShrink:0 }} />
      {children}
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"8px", padding:"0.7rem 1rem", boxShadow:"0 4px 16px rgba(15,76,129,0.12)" }}>
      <div style={{ fontSize:"0.7rem", color:C.structGrey, marginBottom:"0.3rem", fontWeight:600 }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ fontSize:"0.78rem", color:p.color, display:"flex", justifyContent:"space-between", gap:"1.2rem" }}>
          <span>{p.name}</span><strong>{p.value} m³</strong>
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
      <div style={{ display:"grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap:"0.85rem", marginBottom:"0.85rem" }}>
        <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
          <SecTitle>Monthly Runoff — After First-Flush (m³)</SecTitle>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={monthlyRunoff} margin={{ top:4, right:4, bottom:0, left:-14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} vertical={false} />
              <XAxis dataKey="month" tick={{ fill:C.structGrey, fontSize:10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill:C.structGrey, fontSize:9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="runoff" name="Runoff" fill={C.rainfallBlue} radius={[3,3,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1.1rem 1.2rem", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
          <SecTitle>Water Balance — WSE Model (m³)</SecTitle>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={waterBalance} margin={{ top:4, right:4, bottom:0, left:-14 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={C.lightBorder} />
              <XAxis dataKey="month" tick={{ fill:C.structGrey, fontSize:10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill:C.structGrey, fontSize:9 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={0} stroke={C.lightBorder} />
              <Line type="monotone" dataKey="inflow"  name="Inflow"  stroke={C.rainfallBlue}  strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="demand"  name="Demand"  stroke={C.soilAmber}     strokeWidth={2} dot={false} strokeDasharray="5 3" />
              <Line type="monotone" dataKey="storage" name="Storage" stroke={C.rechargeGreen} strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="deficit" name="Deficit" stroke={C.overflowRed}   strokeWidth={1.5} dot={false} strokeDasharray="3 2" />
            </LineChart>
          </ResponsiveContainer>
          <div style={{ display:"flex", gap:"1rem", marginTop:"0.5rem", paddingTop:"0.5rem", borderTop:`1px solid ${C.lightBorder}`, flexWrap:"wrap" }}>
            {[["Inflow",C.rainfallBlue],["Demand",C.soilAmber],["Storage",C.rechargeGreen],["Deficit",C.overflowRed]].map(([l,col]) => (
              <div key={l} style={{ display:"flex", alignItems:"center", gap:"0.35rem", fontSize:"0.65rem", color:C.structGrey }}>
                <div style={{ width:"14px", height:"2.5px", background:col, borderRadius:"1px" }} />{l}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", overflow:"hidden", boxShadow:"0 1px 4px rgba(15,76,129,0.06)" }}>
        <div style={{ padding:"0.85rem 1.1rem", borderBottom:`1px solid ${C.lightBorder}` }}>
          <SecTitle color={C.hydroBlue}>Monthly Water Balance Table</SecTitle>
        </div>
        <div style={{ overflowX:"auto" }}>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:"0.72rem", fontFamily:"'IBM Plex Mono', monospace" }}>
            <thead>
              <tr style={{ background:C.panelGrey }}>
                {["Month","Inflow m³","Demand m³","Storage m³","Deficit m³","Met m³"].map(h => (
                  <th key={h} style={{ padding:"0.55rem 0.85rem", textAlign:"right", color:C.structGrey, fontSize:"0.65rem", fontWeight:600, letterSpacing:"0.05em", whiteSpace:"nowrap", textTransform:"uppercase" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {waterBalance.map((row, i) => (
                <tr key={row.month} style={{ background: i%2===0 ? C.pureWhite : C.panelGrey }}>
                  <td style={{ padding:"0.45rem 0.85rem", color:C.graphite, fontWeight:600 }}>{row.month}</td>
                  <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.rainfallBlue }}>{row.inflow}</td>
                  <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.soilAmber }}>{row.demand}</td>
                  <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.rechargeGreen }}>{row.storage}</td>
                  <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color: row.deficit>0 ? C.overflowRed : C.structGrey }}>{row.deficit}</td>
                  <td style={{ padding:"0.45rem 0.85rem", textAlign:"right", color:C.hydroBlue }}>{row.met}</td>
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
