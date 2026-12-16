import { memo, useState, useCallback } from "react";
import { C, RUNOFF_COEFFICIENTS, inputStyle, selectStyle, labelStyle } from "../constants";

// ─── STABLE PRIMITIVE ATOMS ───────────────────────────────────────────────────
// The KEY insight: these components manage their own string state completely.
// Parent only receives updates via onCommit when the user types a valid number.
// No syncing back from parent → no re-mount → keyboard stays open.

export const StableInput = memo(function StableInput({ initialValue, onCommit, suffix, placeholder }) {
  const [val, setVal] = useState(String(initialValue ?? ""));

  const onChange = useCallback((e) => {
    const raw = e.target.value;
    setVal(raw);
    // propagate numeric immediately so live preview updates
    const n = parseFloat(raw);
    if (!isNaN(n)) onCommit(n);
  }, [onCommit]);

  const onBlur = useCallback((e) => {
    const n = parseFloat(e.target.value);
    if (isNaN(n)) {
      setVal(String(initialValue ?? ""));
      onCommit(parseFloat(initialValue) || 0);
    }
  }, [initialValue, onCommit]);

  return (
    <div style={{ position: "relative" }}>
      <input
        type="text"
        inputMode="decimal"
        value={val}
        onChange={onChange}
        onBlur={onBlur}
        placeholder={placeholder}
        style={{ ...inputStyle, paddingRight: suffix ? "2.8rem" : inputStyle.padding }}
        onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
      />
      {suffix && (
        <span style={{
          position: "absolute", right: "0.8rem", top: "50%", transform: "translateY(-50%)",
          fontSize: "0.75rem", color: C.structGrey, pointerEvents: "none",
        }}>{suffix}</span>
      )}
    </div>
  );
});

export const StableSelect = memo(function StableSelect({ value, onChange, options }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} style={selectStyle}
      onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
      onBlur={e => { e.target.style.borderColor = C.concreteGrey; }}>
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
});

// ─── ROOF BLOCK — fully isolated, stable ──────────────────────────────────────
// Each field has its own local string state. Parent gets updates via stable callbacks.
// No re-keying, no index-based keys, no parent state leaking back in.
export const RoofBlockRow = memo(function RoofBlockRow({ blockId, initialLength, initialWidth, initialRoofType, onUpdate, onRemove, canRemove, index }) {
  const [length, setLength] = useState(String(initialLength ?? ""));
  const [width,  setWidth]  = useState(String(initialWidth  ?? ""));

  const onLenChange = useCallback((e) => {
    const raw = e.target.value;
    setLength(raw);
    const n = parseFloat(raw);
    if (!isNaN(n) && n > 0) onUpdate(blockId, "length", n);
  }, [blockId, onUpdate]);

  const onWidChange = useCallback((e) => {
    const raw = e.target.value;
    setWidth(raw);
    const n = parseFloat(raw);
    if (!isNaN(n) && n > 0) onUpdate(blockId, "width", n);
  }, [blockId, onUpdate]);

  const onLenBlur = useCallback(() => {
    const n = parseFloat(length);
    if (isNaN(n) || n <= 0) { setLength(String(initialLength)); onUpdate(blockId, "length", initialLength); }
  }, [length, initialLength, blockId, onUpdate]);

  const onWidBlur = useCallback(() => {
    const n = parseFloat(width);
    if (isNaN(n) || n <= 0) { setWidth(String(initialWidth)); onUpdate(blockId, "width", initialWidth); }
  }, [width, initialWidth, blockId, onUpdate]);

  const onRoofChange = useCallback((e) => {
    onUpdate(blockId, "roofType", e.target.value);
  }, [blockId, onUpdate]);

  const handleRemove = useCallback(() => onRemove(blockId), [blockId, onRemove]);

  const area  = (parseFloat(length) || 0) * (parseFloat(width) || 0);
  const coeff = RUNOFF_COEFFICIENTS[initialRoofType]?.C ?? 0.80;

  return (
    <div style={{
      background: C.pureWhite, border: `1.5px solid ${C.lightBorder}`,
      borderRadius: "10px", padding: "1rem 1.1rem", marginBottom: "0.85rem",
      boxShadow: "0 1px 4px rgba(15,76,129,0.05)",
    }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div style={{
            width: "28px", height: "28px", borderRadius: "7px",
            background: C.hydroBlue, color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.8rem", fontWeight: 700, flexShrink: 0,
          }}>{index + 1}</div>
          <span style={{ fontSize: "0.82rem", fontWeight: 700, color: C.graphite }}>Block {index + 1}</span>
          {area > 0 && (
            <span style={{
              fontSize: "0.68rem", background: `${C.hydroBlue}12`, color: C.hydroBlue,
              border: `1px solid ${C.hydroBlue}25`, borderRadius: "100px",
              padding: "0.1rem 0.55rem", fontWeight: 700,
            }}>{area.toFixed(0)} m²</span>
          )}
        </div>
        {canRemove && (
          <button onClick={handleRemove} style={{
            background: `${C.overflowRed}0f`, border: `1px solid ${C.overflowRed}30`,
            borderRadius: "6px", cursor: "pointer", color: C.overflowRed,
            fontSize: "0.75rem", padding: "0.3rem 0.65rem", fontWeight: 600,
          }}>Remove</button>
        )}
      </div>

      {/* Dimensions */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.85rem" }}>
        <div>
          <label style={labelStyle}>Length (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={length}
              onChange={onLenChange} onBlur={onLenBlur} placeholder="e.g. 15"
              style={{ ...inputStyle, paddingRight: "2.2rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
            />
            <span style={{ position:"absolute", right:"0.7rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
        <div>
          <label style={labelStyle}>Width (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={width}
              onChange={onWidChange} onBlur={onWidBlur} placeholder="e.g. 10"
              style={{ ...inputStyle, paddingRight: "2.2rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
            />
            <span style={{ position:"absolute", right:"0.7rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
      </div>

      {/* Roof type */}
      <div style={{ marginBottom: "0.75rem" }}>
        <label style={labelStyle}>Roof Material</label>
        <select value={initialRoofType} onChange={onRoofChange} style={selectStyle}
          onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
          onBlur={e => { e.target.style.borderColor = C.concreteGrey; }}>
          {Object.keys(RUNOFF_COEFFICIENTS).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      {/* Strip */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", background:C.panelGrey, borderRadius:"7px", padding:"0.5rem 0.75rem", fontSize:"0.72rem", gap:"0.5rem", flexWrap:"wrap" }}>
        <span style={{ color:C.structGrey }}>Area: <strong style={{ color:C.hydroBlue }}>{area.toFixed(1)} m²</strong></span>
        <span style={{ color:C.structGrey }}>Efficiency: <strong style={{ color:C.rechargeGreen }}>{coeff >= 0.8 ? "Excellent" : coeff >= 0.5 ? "Good" : "Low"}</strong></span>
      </div>
    </div>
  );
});

// ─── SMALL DISPLAY ATOMS ──────────────────────────────────────────────────────
export function SecTitle({ children, color = C.aquiferTeal, icon }) {
  return (
    <div style={{ fontSize:"0.65rem", color, letterSpacing:"0.1em", textTransform:"uppercase", fontWeight:700, marginBottom:"1rem", display:"flex", alignItems:"center", gap:"0.5rem" }}>
      {icon && <span style={{ fontSize:"1rem" }}>{icon}</span>}
      <div style={{ width:"14px", height:"2.5px", background:color, borderRadius:"1px", flexShrink:0 }} />
      {children}
    </div>
  );
}

export function MetricCard({ label, value, unit, color, sub, badge, icon }) {
  return (
    <div style={{ background:C.pureWhite, border:`1px solid ${C.lightBorder}`, borderRadius:"10px", padding:"1rem 1.1rem", borderTop:`3px solid ${color}`, boxShadow:"0 2px 8px rgba(15,76,129,0.06)", position:"relative" }}>
      {badge && <div style={{ position:"absolute", top:"0.6rem", right:"0.7rem", fontSize:"0.55rem", color, background:`${color}18`, border:`1px solid ${color}30`, borderRadius:"4px", padding:"0.12rem 0.4rem", fontWeight:700, letterSpacing:"0.05em" }}>{badge}</div>}
      <div style={{ display:"flex", alignItems:"center", gap:"0.35rem", marginBottom:"0.5rem" }}>
        {icon && <span style={{ fontSize:"1rem" }}>{icon}</span>}
        <div style={{ fontSize:"0.63rem", color:C.structGrey, letterSpacing:"0.07em", textTransform:"uppercase", lineHeight:1.3 }}>{label}</div>
      </div>
      <div style={{ fontSize:"1.7rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color, lineHeight:1 }}>{value}</div>
      {unit && <div style={{ fontSize:"0.7rem", color:C.structGrey, marginTop:"0.15rem" }}>{unit}</div>}
      {sub && <div style={{ fontSize:"0.63rem", color:"#94a3b8", marginTop:"0.25rem", lineHeight:1.4 }}>{sub}</div>}
    </div>
  );
}

export function InfoChip({ label, value, color }) {
  return (
    <div style={{ background:`${color}10`, border:`1px solid ${color}30`, borderRadius:"7px", padding:"0.5rem 0.7rem" }}>
      <div style={{ fontSize:"0.58rem", color:C.structGrey, letterSpacing:"0.07em", textTransform:"uppercase", marginBottom:"0.12rem" }}>{label}</div>
      <div style={{ fontSize:"0.85rem", fontWeight:700, color }}>{value}</div>
    </div>
  );
}

export function DesignRow({ label, value, note }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", padding:"0.5rem 0.75rem", borderBottom:`1px solid ${C.lightBorder}`, gap:"0.5rem" }}>
      <div>
        <div style={{ fontSize:"0.72rem", color:C.structGrey }}>{label}</div>
        {note && <div style={{ fontSize:"0.62rem", color:"#94a3b8", marginTop:"0.06rem" }}>{note}</div>}
      </div>
      <div style={{ fontSize:"0.78rem", fontWeight:700, color:C.hydroBlue, textAlign:"right", flexShrink:0, fontFamily:"'IBM Plex Mono', monospace" }}>{value}</div>
    </div>
  );
}

export function ScoreMeter({ score }) {
  const color = score >= 70 ? C.rechargeGreen : score >= 40 ? C.soilAmber : C.overflowRed;
  const label = score >= 70 ? "Excellent" : score >= 40 ? "Moderate" : "Poor";
  const r = 30, circ = 2 * Math.PI * r;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"1.2rem" }}>
      <svg width="72" height="72" viewBox="0 0 72 72">
        <circle cx="36" cy="36" r={r} fill="none" stroke={C.lightBorder} strokeWidth="6" />
        <circle cx="36" cy="36" r={r} fill="none" stroke={color} strokeWidth="6"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - score / 100)}
          strokeLinecap="round" transform="rotate(-90 36 36)" />
        <text x="36" y="42" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif" fontWeight="700" fontSize="16" fill={color}>{score}</text>
      </svg>
      <div>
        <div style={{ fontSize:"0.62rem", color:C.structGrey, letterSpacing:"0.09em", textTransform:"uppercase" }}>Recharge Suitability · CGWB</div>
        <div style={{ fontSize:"1.3rem", fontFamily:"'Barlow Condensed', sans-serif", fontWeight:700, color }}>{label}</div>
        <div style={{ fontSize:"0.65rem", color:"#94a3b8" }}>Score: {score} / 100</div>
      </div>
    </div>
  );
}

export function StepBar({ step, steps, onStep }) {
  return (
    <div style={{ display:"flex", background:C.pureWhite, borderBottom:`1px solid ${C.lightBorder}`, overflowX:"auto", WebkitOverflowScrolling:"touch" }}>
      {steps.map((s, i) => {
        const active = step === i + 1, done = step > i + 1;
        return (
          <button key={s} onClick={() => onStep(i + 1)} style={{
            flex:"1 1 0", minWidth:"60px", padding:"0.7rem 0.3rem", background:"none", border:"none",
            borderBottom: active ? `3px solid ${C.hydroBlue}` : done ? `3px solid ${C.aquiferTeal}` : "3px solid transparent",
            cursor:"pointer", display:"flex", flexDirection:"column", alignItems:"center", gap:"0.2rem",
          }}>
            <div style={{ width:"22px", height:"22px", borderRadius:"50%", background: active ? C.hydroBlue : done ? C.aquiferTeal : C.concreteGrey, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"0.65rem", fontWeight:700, color: active||done ? "#fff" : C.structGrey, flexShrink:0 }}>
              {done ? "✓" : i + 1}
            </div>
            <div style={{ fontSize:"0.58rem", color: active ? C.hydroBlue : done ? C.aquiferTeal : C.structGrey, textTransform:"uppercase", fontWeight: active ? 700 : 400, whiteSpace:"nowrap", letterSpacing:"0.04em", overflow:"hidden", maxWidth:"100%", textOverflow:"ellipsis" }}>{s}</div>
          </button>
        );
      })}
    </div>
  );
}
