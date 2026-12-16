import { memo, useState, useCallback, useEffect, useRef } from "react";
import { C, RUNOFF_COEFFICIENTS, inputStyle, selectStyle, labelStyle } from "../constants";

// ─── INFO TOOLTIP ─────────────────────────────────────────────────────────────
export function InfoTooltip({ children, content, position = "top" }) {
  const [visible, setVisible] = useState(false);
  return (
    <span style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && (
        <div style={{
          position: "absolute",
          [position === "top" ? "bottom" : "top"]: "calc(100% + 8px)",
          left: "50%", transform: "translateX(-50%)",
          background: C.darkSlate, color: "#fff", fontSize: "0.7rem",
          padding: "0.5rem 0.75rem", borderRadius: "6px", whiteSpace: "nowrap",
          zIndex: 100, boxShadow: C.shadowLg, fontWeight: 400,
          fontFamily: "'IBM Plex Mono', monospace", lineHeight: 1.4,
          pointerEvents: "none",
        }}>
          {content}
        </div>
      )}
    </span>
  );
}

// ─── STABLE PRIMITIVE ATOMS ───────────────────────────────────────────────────
// The KEY insight: these components manage their own string state completely.
// Parent only receives updates via onCommit when user types a valid number.
// No syncing back from parent → no re-mount → keyboard stays open.

export const StableInput = memo(function StableInput({
  initialValue, onCommit, suffix, placeholder,
  min, max, error, success, disabled, onFocus, onBlur,
  autoSelect = true
}) {
  const [val, setVal] = useState(String(initialValue ?? ""));
  const [, setTouched] = useState(false);
  const inputRef = useRef(null);
  const [localError, setLocalError] = useState(null);

  const validate = useCallback((value) => {
    if (value === "" || value === "-") return null;
    const n = parseFloat(value);
    if (isNaN(n)) return "Enter a valid number";
    if (min !== undefined && n < min) return `Minimum value is ${min}`;
    if (max !== undefined && n > max) return `Maximum value is ${max}`;
    return null;
  }, [min, max]);

  const onChange = useCallback((e) => {
    const raw = e.target.value;
    setVal(raw);
    setTouched(true);

    const err = validate(raw);
    setLocalError(err);

    // propagate numeric immediately so live preview updates
    const n = parseFloat(raw);
    if (!isNaN(n) && !err) onCommit(n);
  }, [onCommit, validate]);

  const handleBlur = useCallback((e) => {
    const raw = e.target.value;
    const n = parseFloat(raw);
    const err = validate(raw);
    setLocalError(err);
    setTouched(true);

    if (err || isNaN(n)) {
      setVal(String(initialValue ?? ""));
      onCommit(parseFloat(initialValue) || 0);
    } else if (onBlur) {
      onBlur(n);
    }
  }, [initialValue, onCommit, onBlur, validate]);

  const handleFocus = useCallback((e) => {
    if (autoSelect) e.target.select();
    if (onFocus) onFocus();
  }, [autoSelect, onFocus]);

  const hasError = !!(error || localError);
  const hasSuccess = !!(success) && !localError;
  const style = hasError
    ? { ...inputStyle, borderColor: C.overflowRed }
    : hasSuccess
      ? { ...inputStyle, borderColor: C.rechargeGreen }
      : inputStyle;

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={val}
        onChange={onChange}
        onBlur={handleBlur}
        onFocus={handleFocus}
        placeholder={placeholder}
        disabled={disabled}
        style={{
          ...style,
          paddingRight: suffix ? "3rem" : style.paddingRight,
          opacity: disabled ? 0.6 : 1,
          cursor: disabled ? "not-allowed" : "text",
        }}
        aria-invalid={!!(error || localError)}
        aria-describedby={error || localError ? "input-error" : undefined}
      />
      {(error || localError) && (
        <div id="input-error" style={{
          fontSize: "0.65rem", color: C.overflowRed, marginTop: "0.35rem",
          display: "flex", alignItems: "center", gap: "0.3rem",
        }}>
          <span style={{ fontSize: "0.7rem" }}>⚠</span> {error || localError}
        </div>
      )}
      {suffix && !disabled && (
        <span style={{
          position: "absolute", right: "1rem", top: "50%", transform: "translateY(-50%)",
          fontSize: "0.75rem", color: C.structGrey, pointerEvents: "none",
        }}>{suffix}</span>
      )}
    </div>
  );
});

export const StableSelect = memo(function StableSelect({ value, onChange, options, disabled, error }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      style={{ ...selectStyle, borderColor: error ? C.overflowRed : undefined, opacity: disabled ? 0.6 : 1 }}
      disabled={disabled}
      onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
      onBlur={e => { e.target.style.borderColor = error ? C.overflowRed : C.concreteGrey; }}
      aria-invalid={!!error}
    >
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
});

// ─── ROOF BLOCK — fully isolated, stable, defined at module level ─────────────
export const RoofBlockRow = memo(function RoofBlockRow({ blockId, initialLength, initialWidth, initialRoofType, onUpdate, onRemove, canRemove, index }) {
  const [length, setLength] = useState(String(initialLength ?? ""));
  const [width,  setWidth]  = useState(String(initialWidth  ?? ""));
  const [hovered, setHovered] = useState(false);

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
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: C.pureWhite,
        border: hovered ? `1.5px solid ${C.hydroBlue}40` : `1.5px solid ${C.lightBorder}`,
        borderRadius: "14px", padding: "1.25rem", marginBottom: "0.85rem",
        boxShadow: hovered ? C.shadowMd : C.shadowSm,
        transition: "all 0.2s ease",
        position: "relative", overflow: "hidden",
      }}
    >
      {/* Accent strip */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: "3px",
        background: `linear-gradient(90deg, ${C.hydroBlue}, ${C.aquiferTeal})`,
        opacity: hovered ? 1 : 0.5, transition: "opacity 0.2s ease",
      }} />

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div style={{
            width: "30px", height: "30px", borderRadius: "8px",
            background: `linear-gradient(135deg, ${C.hydroBlue}, ${C.hydroBlueLight})`,
            color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: "0.8rem", fontWeight: 700, flexShrink: 0,
            boxShadow: "0 2px 6px rgba(15,76,129,0.2)",
          }}>{index + 1}</div>
          <div>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: C.graphite, display: "block", lineHeight: 1.2 }}>Block {index + 1}</span>
            {area > 0 && (
              <span style={{ fontSize: "0.65rem", color: C.structGrey }}>{area.toFixed(1)} m²</span>
            )}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          {canRemove && (
            <button onClick={handleRemove} style={{
              background: hovered ? C.overflowRedPale : "transparent",
              border: hovered ? `1px solid ${C.overflowRed}40` : `1px solid transparent`,
              borderRadius: "8px", cursor: "pointer", color: C.overflowRed,
              fontSize: "0.72rem", padding: "0.35rem 0.65rem", fontWeight: 600,
              transition: "all 0.15s ease",
              display: "flex", alignItems: "center", gap: "0.3rem",
            }}>
              <span style={{ fontSize: "0.8rem" }}>✕</span> Remove
            </button>
          )}
        </div>
      </div>

      {/* Dimensions */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "1rem" }}>
        <div>
          <label style={labelStyle}>Length (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={length}
              onChange={onLenChange} onBlur={onLenBlur} placeholder="e.g. 15"
              style={{ ...inputStyle, paddingRight: "2.5rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
              onBlurCapture={e => { if (!e.target.value) e.target.style.borderColor = C.concreteGrey; }}
            />
            <span style={{ position:"absolute", right:"0.8rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
        <div>
          <label style={labelStyle}>Width (m)</label>
          <div style={{ position: "relative" }}>
            <input type="text" inputMode="decimal" value={width}
              onChange={onWidChange} onBlur={onWidBlur} placeholder="e.g. 10"
              style={{ ...inputStyle, paddingRight: "2.5rem" }}
              onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
              onBlurCapture={e => { if (!e.target.value) e.target.style.borderColor = C.concreteGrey; }}
            />
            <span style={{ position:"absolute", right:"0.8rem", top:"50%", transform:"translateY(-50%)", fontSize:"0.72rem", color:C.structGrey, pointerEvents:"none" }}>m</span>
          </div>
        </div>
      </div>

      {/* Roof type */}
      <div style={{ marginBottom: "1rem" }}>
        <label style={labelStyle}>Roof Material</label>
        <select value={initialRoofType} onChange={onRoofChange} style={selectStyle}
          onFocus={e => { e.target.style.borderColor = C.hydroBlue; }}
          onBlur={e => { e.target.style.borderColor = C.concreteGrey; }}>
          {Object.keys(RUNOFF_COEFFICIENTS).map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      {/* Stats bar */}
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        background: C.panelGrey, borderRadius: "10px", padding: "0.6rem 0.85rem",
        gap: "0.5rem", flexWrap: "wrap",
      }}>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          <span style={{ fontSize: "0.68rem", color: C.structGrey }}>
            Area: <strong style={{ color: C.hydroBlue }}>{area.toFixed(1)} m²</strong>
          </span>
          <span style={{ fontSize: "0.68rem", color: C.structGrey }}>
            C = <strong style={{ color: C.rechargeGreen }}>{coeff}</strong>
          </span>
        </div>
        {area > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
            <div style={{ width: "40px", height: "4px", borderRadius: "2px", background: C.lightBorder, overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${Math.min((area / 200) * 100, 100)}%`,
                background: `linear-gradient(90deg, ${C.rainfallBlue}, ${C.hydroBlue})`,
                borderRadius: "2px", transition: "width 0.3s ease",
              }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
});

// ─── ANIMATED NUMBER ──────────────────────────────────────────────────────────
export function AnimatedNumber({ value, duration = 400, decimals = 0, suffix = "" }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  const frameRef = useRef(null);

  useEffect(() => {
    const from = prevRef.current;
    const to = typeof value === "number" ? value : parseFloat(value) || 0;
    const startTime = performance.now();
    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (to - from) * eased;
      setDisplay(current);
      if (progress < 1) frameRef.current = requestAnimationFrame(animate);
      else prevRef.current = to;
    };
    frameRef.current = requestAnimationFrame(animate);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, [value, duration]);

  return <>{typeof display === "number" ? display.toFixed(decimals) : display}{suffix}</>;
}

// ─── SMALL DISPLAY ATOMS ──────────────────────────────────────────────────────
export function SecTitle({ children, color = C.aquiferTeal, icon }) {
  return (
    <div style={{
      fontSize: "0.68rem", color, letterSpacing: "0.12em", textTransform: "uppercase",
      fontWeight: 700, marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem",
    }}>
      {icon && <span style={{ fontSize: "1.1rem" }}>{icon}</span>}
      <div style={{ width: "16px", height: "3px", background: color, borderRadius: "2px", flexShrink: 0 }} />
      {children}
    </div>
  );
}

export function MetricCard({ label, value, unit, color, sub, badge, icon, animated, decimals = 0, suffix = "" }) {
  const [hovered, setHovered] = useState(false);
  const displayValue = animated && typeof value === "number"
    ? <><AnimatedNumber value={value} decimals={decimals} />{suffix}</>
    : value;
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: C.pureWhite, border: `1px solid ${C.lightBorder}`, borderRadius: "14px",
        padding: "1.1rem 1.2rem", borderTop: `3px solid ${color}`,
        boxShadow: hovered ? C.shadowMd : C.shadowSm, position: "relative",
        transition: "all 0.2s ease", transform: hovered ? "translateY(-2px)" : "none",
      }}
    >
      {badge && (
        <div style={{
          position: "absolute", top: "0.65rem", right: "0.75rem", fontSize: "0.55rem",
          color, background: `${color}12`, border: `1px solid ${color}25`,
          borderRadius: "6px", padding: "0.15rem 0.5rem", fontWeight: 700, letterSpacing: "0.06em",
        }}>{badge}</div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.5rem" }}>
        {icon && <span style={{ fontSize: "1.1rem" }}>{icon}</span>}
        <div style={{
          fontSize: "0.62rem", color: C.structGrey, letterSpacing: "0.08em",
          textTransform: "uppercase", lineHeight: 1.3,
        }}>{label}</div>
      </div>
      <div style={{
        fontSize: "1.9rem", fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 700,
        color, lineHeight: 1,
      }}>{displayValue}</div>
      {unit && (
        <div style={{ fontSize: "0.68rem", color: C.structGrey, marginTop: "0.2rem" }}>{unit}</div>
      )}
      {sub && (
        <div style={{ fontSize: "0.62rem", color: "#94a3b8", marginTop: "0.3rem", lineHeight: 1.4 }}>{sub}</div>
      )}
    </div>
  );
}

export function InfoChip({ label, value, color }) {
  return (
    <div style={{
      background: `${color}08`, border: `1px solid ${color}25`, borderRadius: "10px",
      padding: "0.6rem 0.75rem", transition: "all 0.15s ease",
    }}>
      <div style={{
        fontSize: "0.56rem", color: C.structGrey, letterSpacing: "0.08em",
        textTransform: "uppercase", marginBottom: "0.2rem", fontWeight: 600,
      }}>{label}</div>
      <div style={{ fontSize: "0.9rem", fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

export function DesignRow({ label, value, note }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "flex-start",
      padding: "0.65rem 0.85rem", borderBottom: `1px solid ${C.lightBorder}`, gap: "0.5rem",
    }}>
      <div>
        <div style={{ fontSize: "0.75rem", color: C.structGrey }}>{label}</div>
        {note && <div style={{ fontSize: "0.62rem", color: "#94a3b8", marginTop: "0.1rem" }}>{note}</div>}
      </div>
      <div style={{
        fontSize: "0.8rem", fontWeight: 700, color: C.hydroBlue, textAlign: "right",
        flexShrink: 0, fontFamily: "'IBM Plex Mono', monospace",
      }}>{value}</div>
    </div>
  );
}

export function ScoreMeter({ score }) {
  const color = score >= 70 ? C.rechargeGreen : score >= 40 ? C.soilAmber : C.overflowRed;
  const label = score >= 70 ? "Excellent" : score >= 40 ? "Moderate" : "Poor";
  const r = 30, circ = 2 * Math.PI * r;
  const [animatedOffset, setAnimatedOffset] = useState(circ);

  useEffect(() => {
    const timer = setTimeout(() => setAnimatedOffset(circ * (1 - score / 100)), 50);
    return () => clearTimeout(timer);
  }, [score, circ]);

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "1.3rem" }}>
      <div style={{ position: "relative" }}>
        <svg width="76" height="76" viewBox="0 0 76 76">
          <circle cx="38" cy="38" r={r} fill="none" stroke={C.lightBorder} strokeWidth="6" />
          <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="6"
            strokeDasharray={circ} strokeDashoffset={animatedOffset}
            strokeLinecap="round" transform="rotate(-90 38 38)"
            style={{ transition: "stroke-dashoffset 0.8s ease-out" }} />
          <text x="38" y="44" textAnchor="middle" fontFamily="'Barlow Condensed',sans-serif"
            fontWeight="700" fontSize="17" fill={color}>{score}</text>
        </svg>
      </div>
      <div>
        <div style={{
          fontSize: "0.62rem", color: C.structGrey, letterSpacing: "0.1em",
          textTransform: "uppercase", fontWeight: 600,
        }}>Recharge Suitability · CGWB</div>
        <div style={{
          fontSize: "1.4rem", fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 700, color, marginTop: "0.1rem",
        }}>{label}</div>
        <div style={{ fontSize: "0.65rem", color: "#94a3b8" }}>Score: {score} / 100</div>
      </div>
    </div>
  );
}

export function StepBar({ step, steps, onStep, completedSteps = [], isMobile }) {
  const progress = (step / steps.length) * 100;

  return (
    <div style={{
      background: C.pureWhite, borderBottom: `1px solid ${C.lightBorder}`,
      position: "relative", overflow: "hidden",
    }}>
      {/* Progress bar */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, height: "3px", width: `${progress}%`,
        background: `linear-gradient(90deg, ${C.hydroBlue}, ${C.aquiferTeal})`,
        transition: "width 0.4s ease", borderRadius: "0 2px 2px 0",
      }} />

      <div style={{ display: "flex", overflowX: "auto", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {steps.map((s, i) => {
          const active = step === i + 1;
          const done = completedSteps.includes(i + 1);
          return (
            <button key={s} onClick={() => onStep(i + 1)} style={{
              flex: "1 1 0", minWidth: isMobile ? "58px" : "65px", padding: isMobile ? "0.6rem 0.4rem" : "0.75rem 0.5rem",
              background: active ? `${C.hydroBlue}08` : "none", border: "none",
              borderBottom: active ? `3px solid ${C.hydroBlue}` : "3px solid transparent",
              cursor: "pointer", display: "flex", flexDirection: "column",
              alignItems: "center", gap: "0.25rem", transition: "all 0.2s ease",
              position: "relative",
            }}
            onMouseEnter={e => { if (!active) e.currentTarget.style.background = `${C.hydroBlue}05`; }}
            onMouseLeave={e => { if (!active) e.currentTarget.style.background = "none"; }}
            >
              <div style={{
                width: isMobile ? "22px" : "26px", height: isMobile ? "22px" : "26px", borderRadius: isMobile ? "6px" : "8px",
                background: active ? C.hydroBlue : done ? C.rechargeGreen : C.panelGrey,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: "0.7rem", fontWeight: 700, color: active || done ? "#fff" : C.structGrey,
                flexShrink: 0, transition: "all 0.2s ease",
                boxShadow: active ? "0 2px 8px rgba(15,76,129,0.2)" : "none",
              }}>
                {done ? "✓" : i + 1}
              </div>
              <div style={{
                fontSize: isMobile ? "0.5rem" : "0.58rem", color: active ? C.hydroBlue : done ? C.rechargeGreen : C.structGrey,
                textTransform: "uppercase", fontWeight: active ? 700 : 400,
                whiteSpace: "nowrap", letterSpacing: "0.05em", transition: "color 0.2s ease",
              }}>{s}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
