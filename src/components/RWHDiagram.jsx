import { memo } from "react";

/**
 * Interactive SVG diagram of the RWH system.
 * Shows: Roof → Gutter → Downpipe → First-Flush → Filter → Tank → Overflow
 * All dimensions are dynamic based on calculated values.
 */
const RWHDiagram = memo(function RWHDiagram({ dp, tankSize, pipeDia, filterArea, filterDia, firstFlushVol, isMobile }) {
  const W = isMobile ? 340 : 520;
  const H = isMobile ? 320 : 360;

  return (
    <div style={{
      background: "linear-gradient(135deg, #E8F2FA, #E0F7F7)",
      border: "1px solid #E2E8F0", borderRadius: "14px",
      padding: isMobile ? "0.75rem" : "1rem", overflow: "hidden",
    }}>
      <div style={{
        fontSize: "0.6rem", color: "#0F4C81", letterSpacing: "0.12em",
        textTransform: "uppercase", fontWeight: 700, marginBottom: "0.75rem",
        display: "flex", alignItems: "center", gap: "0.4rem",
      }}>
        <span style={{ fontSize: "0.85rem" }}>💧</span> System Schematic — Auto-Scaled
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: isMobile ? "280px" : "320px" }}>
        <defs>
          <linearGradient id="waterGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#42A5F5" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#1565C0" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="roofGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#78909C" />
            <stop offset="100%" stopColor="#546E7A" />
          </linearGradient>
          <linearGradient id="tankGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1565C0" />
            <stop offset="100%" stopColor="#0A3560" />
          </linearGradient>
          <filter id="shadow">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.15" />
          </filter>
        </defs>

        {/* === ROOF === */}
        <polygon points={`${isMobile?30:60},${isMobile?40:50} ${isMobile?160:260},${isMobile?40:50} ${isMobile?140:230},${isMobile?80:100} ${isMobile?30:60},${isMobile?80:100}`}
          fill="url(#roofGrad)" filter="url(#shadow)" />
        <text x={isMobile?95:160} y={isMobile?65:78} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          ROOF CATCHMENT
        </text>
        <text x={isMobile?95:160} y={isMobile?75:92} textAnchor="middle" fill="rgba(255,255,255,0.7)" fontSize="7" fontFamily="'IBM Plex Mono',monospace">
          C = 0.80 · Area shown on right
        </text>

        {/* === GUTTER === */}
        <rect x={isMobile?140:230} y={isMobile?78:98} width={isMobile?40:55} height="6" rx="2" fill="#78909C" />
        <text x={isMobile?160:257} y={isMobile?74:94} textAnchor="middle" fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">GUTTER</text>

        {/* === DOWNPIPE === */}
        <rect x={isMobile?155:252} y={isMobile?84:104} width="8" height={isMobile?60:80} rx="2" fill="#546E7A" />
        <text x={isMobile?175:272} y={isMobile?115:144} fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">
          DOWNPIPE
        </text>
        <text x={isMobile?175:272} y={isMobile?123:154} fill="#0F4C81" fontSize="7" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          {pipeDia}mm
        </text>

        {/* === FIRST FLUSH === */}
        <rect x={isMobile?145:240} y={isMobile?144:184} width={isMobile?30:40} height={isMobile?30:36} rx="6"
          fill="#E8F2FA" stroke="#1565C0" strokeWidth="1.5" filter="url(#shadow)" />
        <text x={isMobile?160:260} y={isMobile?157:198} textAnchor="middle" fill="#0F4C81" fontSize="5.5" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          FIRST
        </text>
        <text x={isMobile?160:260} y={isMobile?163:204} textAnchor="middle" fill="#0F4C81" fontSize="5.5" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          FLUSH
        </text>
        <text x={isMobile?160:260} y={isMobile?171:214} textAnchor="middle" fill="#1565C0" fontSize="6" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          {firstFlushVol}L
        </text>

        {/* === FILTER === */}
        <rect x={isMobile?140:235} y={isMobile?178:224} width={isMobile?40:50} height={isMobile?35:42} rx="8"
          fill="#E0F7F7" stroke="#00A6A6" strokeWidth="1.5" filter="url(#shadow)" />
        {/* Filter layers */}
        <rect x={isMobile?144:239} y={isMobile?200:250} width={isMobile?32:42} height="8" rx="2" fill="#D7CCC8" opacity="0.7" />
        <rect x={isMobile?144:239} y={isMobile?208:258} width={isMobile?32:42} height="8" rx="2" fill="#BCAAA4" opacity="0.7" />
        <text x={isMobile?160:260} y={isMobile?192:240} textAnchor="middle" fill="#00A6A6" fontSize="5.5" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          DUAL FILTER
        </text>
        <text x={isMobile?160:260} y={isMobile?199:248} textAnchor="middle" fill="#00A6A6" fontSize="6" fontFamily="'IBM Plex Mono',monospace">
          ∅{filterDia}m
        </text>

        {/* === CONNECTING PIPE (filter → tank) === */}
        <line x1={isMobile?140:235} y1={isMobile?195:245} x2={isMobile?90:160} y2={isMobile?195:245}
          stroke="#546E7A" strokeWidth="4" strokeLinecap="round" />

        {/* === TANK === */}
        <rect x={isMobile?40:80} y={isMobile?185:232} width={isMobile?52:76} height={isMobile?55:68} rx="6"
          fill="url(#tankGrad)" filter="url(#shadow)" />
        {/* Water level */}
        <rect x={isMobile?43:83} y={isMobile?208:260} width={isMobile?46:70} height={isMobile?29:37} rx="3"
          fill="url(#waterGrad)" opacity="0.6" />
        <text x={isMobile?66:118} y={isMobile?205:255} textAnchor="middle" fill="#fff" fontSize="7" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
          TANK
        </text>
        <text x={isMobile?66:118} y={isMobile?214:266} textAnchor="middle" fill="rgba(255,255,255,0.8)" fontSize="9" fontWeight="700" fontFamily="'Barlow Condensed',sans-serif">
          {tankSize} m³
        </text>
        <text x={isMobile?66:118} y={isMobile?223:278} textAnchor="middle" fill="rgba(255,255,255,0.6)" fontSize="5.5" fontFamily="'IBM Plex Mono',monospace">
          {dp.tankL}×{dp.tankB}×{dp.tankD}m
        </text>

        {/* === OVERFLOW === */}
        <line x1={isMobile?92:156} y1={isMobile?215:262} x2={isMobile?130:210} y2={isMobile?215:262}
          stroke="#C62828" strokeWidth="2" strokeDasharray="4 3" />
        <text x={isMobile?132:214} y={isMobile?213:260} fill="#C62828" fontSize="5.5" fontWeight="600" fontFamily="'IBM Plex Mono',monospace">
          OVERFLOW →
        </text>
        <text x={isMobile?132:214} y={isMobile?220:267} fill="#94a3b8" fontSize="5" fontFamily="'IBM Plex Mono',monospace">
          storm drain
        </text>

        {/* === LABELS (right side) === */}
        <g transform={`translate(${isMobile?195:310}, 0)`}>
          {/* Area label */}
          <rect x="0" y={isMobile?45:55} width={isMobile?120:180} height={isMobile?22:26} rx="4" fill="#F4F7FB" stroke="#E2E8F0" strokeWidth="0.5" />
          <text x="8" y={isMobile?59:72} fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">TOTAL CATCHMENT</text>
          <text x={isMobile?112:172} y={isMobile?59:72} textAnchor="end" fill="#0F4C81" fontSize="8" fontWeight="700" fontFamily="'Barlow Condensed',sans-serif">
            {/* area injected from parent */}
          </text>

          {/* Pipe label */}
          <rect x="0" y={isMobile?110:140} width={isMobile?120:180} height={isMobile?18:22} rx="4" fill="#F4F7FB" stroke="#E2E8F0" strokeWidth="0.5" />
          <text x="8" y={isMobile?122:154} fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">DOWNPIPE</text>
          <text x={isMobile?112:172} y={isMobile?122:154} textAnchor="end" fill="#0F4C81" fontSize="7" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
            {pipeDia}mm PVC
          </text>

          {/* Filter label */}
          <rect x="0" y={isMobile?180:225} width={isMobile?120:180} height={isMobile?18:22} rx="4" fill="#F4F7FB" stroke="#E2E8F0" strokeWidth="0.5" />
          <text x="8" y={isMobile?192:239} fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">FILTER BED</text>
          <text x={isMobile?112:172} y={isMobile?192:239} textAnchor="end" fill="#00A6A6" fontSize="7" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
            {filterArea}m² · ∅{filterDia}m
          </text>

          {/* Peak flow label */}
          <rect x="0" y={isMobile?248:300} width={isMobile?120:180} height={isMobile?18:22} rx="4" fill="#F4F7FB" stroke="#E2E8F0" strokeWidth="0.5" />
          <text x="8" y={isMobile?260:314} fill="#64748B" fontSize="6" fontFamily="'IBM Plex Mono',monospace">PEAK FLOW</text>
          <text x={isMobile?112:172} y={isMobile?260:314} textAnchor="end" fill="#1565C0" fontSize="7" fontWeight="700" fontFamily="'IBM Plex Mono',monospace">
            {(dp.peakFlow * 1000).toFixed(2)} L/s
          </text>
        </g>

        {/* Flow arrows */}
        {[0, 1, 2].map(i => (
          <g key={i}>
            <circle cx={isMobile?160:257} cy={isMobile?(130+i*14):(165+i*18)} r="2" fill="#42A5F5" opacity="0.6">
              <animate attributeName="opacity" values="0.3;0.8;0.3" dur="1.5s" repeatCount="indefinite" begin={`${i*0.3}s`} />
            </circle>
          </g>
        ))}
      </svg>
    </div>
  );
});

export default RWHDiagram;
