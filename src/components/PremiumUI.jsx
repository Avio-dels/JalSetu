import { memo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { colors, palette, typography, spacing, radius, shadows, transitions, preset, zIndex } from "../styles/tokens";

// ─── ANIMATED CARD ──────────────────────────────────────────────────────────
export const Card = memo(function Card({
  children, elevated, interactive, glass, accent, className, style, ...props
}) {
  const [hovered, setHovered] = useState(false);
  const baseStyle = {
    ...preset.card,
    ...(elevated && preset.cardElevated),
    ...(glass && preset.glass),
    ...(accent && { borderTop: `3px solid ${accent}` }),
    ...(hovered && !interactive && preset.cardHover),
    ...(interactive && { cursor: "pointer" }),
    ...style,
  };
  return (
    <div
      className={className}
      style={baseStyle}
      onMouseEnter={() => interactive && setHovered(true)}
      onMouseLeave={() => interactive && setHovered(false)}
      {...props}
    >
      {children}
    </div>
  );
});

// ─── ANIMATED BUTTON ────────────────────────────────────────────────────────
export const Button = memo(function Button({
  children, variant = "primary", size = "md", icon, iconRight,
  loading, disabled, fullWidth, ghost, danger, ...props
}) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const sizeMap = {
    sm: { padding: "0.4rem 0.85rem", fontSize: typography.fontSize.xs, minHeight: "32px" },
    md: { padding: "0.6rem 1.1rem", fontSize: typography.fontSize.sm, minHeight: "38px" },
    lg: { padding: "0.75rem 1.5rem", fontSize: typography.fontSize.base, minHeight: "44px" },
  };

  const variantMap = {
    primary: {
      background: hovered ? colors.primaryHover : colors.primary,
      color: colors.textInverse,
      boxShadow: pressed ? shadows.xs : (hovered ? shadows.md : shadows.sm),
    },
    secondary: {
      background: hovered ? colors.surfaceHover : colors.surface,
      color: colors.text,
      border: `1.5px solid ${hovered ? colors.primary : colors.border}`,
      boxShadow: pressed ? shadows.xs : shadows.xs,
    },
    accent: {
      background: hovered ? colors.accentHover : colors.accent,
      color: colors.textInverse,
      boxShadow: pressed ? shadows.xs : (hovered ? shadows.md : shadows.sm),
    },
    ghost: {
      background: hovered ? `${colors.primary}08` : "transparent",
      color: colors.primary,
      border: "none",
    },
    danger: {
      background: hovered ? colors.danger : colors.dangerLight,
      color: hovered ? colors.textInverse : colors.danger,
      border: `1px solid ${colors.danger}20`,
    },
  };

  const style = {
    ...preset.btnBase,
    ...sizeMap[size],
    ...(variantMap[ghost ? "ghost" : danger ? "danger" : variant]),
    ...(fullWidth && { width: "100%" }),
    opacity: disabled ? 0.5 : 1,
    cursor: disabled ? "not-allowed" : "pointer",
    transform: pressed ? "scale(0.98)" : hovered ? "translateY(-1px)" : "none",
  };

  return (
    <button
      style={style}
      disabled={disabled || loading}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      {...props}
    >
      {loading ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" style={{ animation: "spin 1s linear infinite" }}>
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="32" strokeDashoffset="12" strokeLinecap="round" />
          </svg>
          Loading…
        </span>
      ) : (
        <>
          {icon && <span style={{ fontSize: "1.1em" }}>{icon}</span>}
          {children}
          {iconRight && <span style={{ fontSize: "1.1em" }}>{iconRight}</span>}
        </>
      )}
    </button>
  );
});

// ─── PREMIUM INPUT ──────────────────────────────────────────────────────────
export const Input = memo(function Input({
  label, suffix, error, success, note, icon, ...props
}) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const borderColor = error ? colors.danger : success ? colors.success : focused ? colors.borderFocus : hovered ? palette.slate300 : colors.border;
  const bgColor = error ? colors.dangerLight : focused ? `${colors.primary}03` : colors.surface;

  return (
    <div style={{ marginBottom: spacing[3] }}>
      {label && (
        <label style={{
          display: "block", fontSize: typography.fontSize.xs,
          fontFamily: typography.fontFamily.body,
          letterSpacing: typography.letterSpacing.widest,
          color: colors.textSecondary, marginBottom: spacing[1.5],
          textTransform: "uppercase", fontWeight: typography.fontWeight.semibold,
          transition: `color ${transitions.fast}`,
        }}>{label}</label>
      )}
      <div style={{ position: "relative" }}>
        {icon && (
          <span style={{
            position: "absolute", left: "0.85rem", top: "50%", transform: "translateY(-50%)",
            fontSize: "0.9rem", color: focused ? colors.primary : colors.textMuted,
            transition: `color ${transitions.fast}`, pointerEvents: "none",
          }}>{icon}</span>
        )}
        <input
          style={{
            ...preset.inputBase,
            borderColor,
            background: bgColor,
            boxShadow: focused ? shadows.focus : shadows.xs,
            paddingLeft: icon ? "2.5rem" : undefined,
            paddingRight: suffix ? "2.8rem" : undefined,
          }}
          onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          {...props}
        />
        {suffix && (
          <span style={{
            position: "absolute", right: "0.85rem", top: "50%", transform: "translateY(-50%)",
            fontSize: typography.fontSize.xs, color: colors.textMuted,
            pointerEvents: "none", fontFamily: typography.fontFamily.body,
          }}>{suffix}</span>
        )}
      </div>
      {error && (
        <div style={{ fontSize: "0.65rem", color: colors.danger, marginTop: spacing[1], display: "flex", alignItems: "center", gap: "0.3rem" }}>
          <span>⚠</span> {error}
        </div>
      )}
      {note && !error && (
        <div style={{ fontSize: "0.6rem", color: colors.textMuted, marginTop: spacing[1], lineHeight: 1.5 }}>{note}</div>
      )}
    </div>
  );
});

// ─── PREMIUM SELECT ─────────────────────────────────────────────────────────
export const Select = memo(function Select({ label, options, note, ...props }) {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const borderColor = focused ? colors.borderFocus : hovered ? palette.slate300 : colors.border;

  return (
    <div style={{ marginBottom: spacing[3] }}>
      {label && (
        <label style={{
          display: "block", fontSize: typography.fontSize.xs,
          fontFamily: typography.fontFamily.body,
          letterSpacing: typography.letterSpacing.widest,
          color: colors.textSecondary, marginBottom: spacing[1.5],
          textTransform: "uppercase", fontWeight: typography.fontWeight.semibold,
        }}>{label}</label>
      )}
      <div style={{ position: "relative" }}>
        <select
          style={{
            ...preset.inputBase,
            borderColor,
            cursor: "pointer",
            appearance: "none",
            backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1l5 5 5-5' stroke='%2394A3B8' stroke-width='1.5' fill='none' stroke-linecap='round'/%3E%3C/svg%3E")`,
            backgroundRepeat: "no-repeat",
            backgroundPosition: "right 0.85rem center",
            paddingRight: "2.5rem",
            boxShadow: focused ? shadows.focus : shadows.xs,
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          {...props}
        >
          {options.map(o => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>
      {note && <div style={{ fontSize: "0.6rem", color: colors.textMuted, marginTop: spacing[1] }}>{note}</div>}
    </div>
  );
});

// ─── METRIC CARD ────────────────────────────────────────────────────────────
export const MetricCard = memo(function MetricCard({ label, value, unit, color, sub, icon, badge, decimals = 0, suffix = "" }) {
  const [hovered, setHovered] = useState(false);
  return (
    <motion.div
      whileHover={{ y: -3, boxShadow: shadows.lg }}
      transition={{ duration: 0.2 }}
      style={{
        background: colors.surface, border: `1px solid ${colors.border}`,
        borderRadius: radius.lg, padding: spacing[4],
        borderTop: `3px solid ${color}`,
        boxShadow: hovered ? shadows.md : shadows.sm,
        position: "relative", overflow: "hidden",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Subtle gradient overlay */}
      <div style={{
        position: "absolute", top: 0, right: 0, width: "80px", height: "80px",
        background: `radial-gradient(circle at top right, ${color}08, transparent 70%)`,
        pointerEvents: "none",
      }} />
      {badge && (
        <div style={{
          position: "absolute", top: spacing[2.5], right: spacing[2.5],
          fontSize: "0.5rem", color, background: `${color}10`,
          border: `1px solid ${color}20`, borderRadius: radius.full,
          padding: "0.15rem 0.5rem", fontWeight: typography.fontWeight.bold,
          letterSpacing: typography.letterSpacing.wide,
        }}>{badge}</div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: spacing[1.5], marginBottom: spacing[2] }}>
        {icon && <span style={{ fontSize: "1rem" }}>{icon}</span>}
        <div style={{
          fontSize: typography.fontSize.xs, color: colors.textSecondary,
          letterSpacing: typography.letterSpacing.widest, textTransform: "uppercase",
          lineHeight: typography.lineHeight.tight,
        }}>{label}</div>
      </div>
      <div style={{
        fontSize: "1.75rem", fontFamily: typography.fontFamily.display,
        fontWeight: typography.fontWeight.bold, color, lineHeight: 1,
        letterSpacing: typography.letterSpacing.tight,
      }}>{typeof value === "number" ? value.toFixed(decimals) : value}{suffix}</div>
      {unit && <div style={{ fontSize: typography.fontSize.xs, color: colors.textMuted, marginTop: spacing[1] }}>{unit}</div>}
      {sub && <div style={{ fontSize: "0.6rem", color: colors.textMuted, marginTop: spacing[1.5], lineHeight: 1.5 }}>{sub}</div>}
    </motion.div>
  );
});

// ─── SECTION TITLE ──────────────────────────────────────────────────────────
export const SectionTitle = memo(function SectionTitle({ children, color = colors.accent, icon, action, size = "md" }) {
  const sizeMap = {
    sm: { fontSize: typography.fontSize.xs },
    md: { fontSize: typography.fontSize.xs },
    lg: { fontSize: typography.fontSize.sm },
  };
  return (
    <div style={{
      ...sizeMap[size], color, letterSpacing: typography.letterSpacing.wider,
      textTransform: "uppercase", fontWeight: typography.fontWeight.bold,
      marginBottom: spacing[3.5], display: "flex", alignItems: "center",
      justifyContent: "space-between", gap: spacing[2],
      fontFamily: typography.fontFamily.body,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: spacing[2] }}>
        {icon && <span style={{ fontSize: "1rem" }}>{icon}</span>}
        <div style={{ width: "16px", height: "3px", background: color, borderRadius: "2px", flexShrink: 0 }} />
        {children}
      </div>
      {action}
    </div>
  );
});

// ─── SCORE METER (animated) ─────────────────────────────────────────────────
export const ScoreMeter = memo(function ScoreMeter({ score, size = 76 }) {
  const color = score >= 70 ? colors.success : score >= 40 ? colors.warning : colors.danger;
  const label = score >= 70 ? "Excellent" : score >= 40 ? "Moderate" : "Poor";
  const r = size / 2 - 6;
  const circ = 2 * Math.PI * r;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: spacing[4] }}>
      <div style={{ position: "relative", width: `${size}px`, height: `${size}px`, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={`${color}15`} strokeWidth="6" />
          <motion.circle
            cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="6"
            strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`}
            initial={{ strokeDasharray: circ, strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ * (1 - score / 100) }}
            transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
          />
          <text x={size/2} y={size/2 + 2} textAnchor="middle" fontFamily={typography.fontFamily.display}
            fontWeight={typography.fontWeight.bold} fontSize={size * 0.22} fill={color}>{score}</text>
        </svg>
      </div>
      <div>
        <div style={{
          fontSize: "0.58rem", color: colors.textSecondary, letterSpacing: typography.letterSpacing.widest,
          textTransform: "uppercase", fontFamily: typography.fontFamily.body,
        }}>Recharge Suitability · CGWB</div>
        <div style={{
          fontSize: typography.fontSize.xl, fontFamily: typography.fontFamily.display,
          fontWeight: typography.fontWeight.bold, color, marginTop: spacing[0.5],
        }}>{label}</div>
        <div style={{ fontSize: typography.fontSize.xs, color: colors.textMuted, fontFamily: typography.fontFamily.body }}>
          Score: {score} / 100
        </div>
      </div>
    </div>
  );
});

// ─── TAB BAR ────────────────────────────────────────────────────────────────
export const TabBar = memo(function TabBar({ tabs, activeTab, onTabChange, isMobile }) {
  return (
    <div style={{
      display: "flex", background: colors.surface, borderRadius: radius.lg,
      border: `1px solid ${colors.border}`, padding: "4px", marginBottom: spacing[4],
      gap: "3px", overflowX: "auto", WebkitOverflowScrolling: "touch",
      boxShadow: shadows.xs,
    }}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => onTabChange(t.id)} style={{
          flex: "1 1 auto", minWidth: isMobile ? "62px" : "auto",
          padding: isMobile ? "0.4rem 0.45rem" : "0.5rem 0.6rem",
          border: "none", borderRadius: radius.md,
          background: activeTab === t.id ? colors.primary : "transparent",
          color: activeTab === t.id ? colors.textInverse : colors.textSecondary,
          fontFamily: typography.fontFamily.body,
          fontSize: isMobile ? typography.fontSize.xs : "0.7rem",
          fontWeight: activeTab === t.id ? typography.fontWeight.bold : typography.fontWeight.medium,
          cursor: "pointer", whiteSpace: "nowrap",
          transition: `all ${transitions.fast}`,
          boxShadow: activeTab === t.id ? `0 2px 8px ${colors.primary}30` : "none",
        }}>{t.label}</button>
      ))}
    </div>
  );
});

// ─── STEP BAR (premium) ─────────────────────────────────────────────────────
export const StepBar = memo(function StepBar({ step, steps, onStep, completedSteps = [], isMobile }) {
  const progress = (step / steps.length) * 100;

  return (
    <div style={{
      background: colors.surface, borderBottom: `1px solid ${colors.border}`,
      position: "relative", overflow: "hidden",
    }}>
      {/* Animated progress bar */}
      <motion.div
        style={{
          position: "absolute", bottom: 0, left: 0, height: "3px",
          background: `linear-gradient(90deg, ${colors.primary}, ${colors.accent})`,
          borderRadius: "0 2px 2px 0",
        }}
        initial={{ width: "0%" }}
        animate={{ width: `${progress}%` }}
        transition={{ duration: 0.4, ease: "easeOut" }}
      />

      <div style={{ display: "flex", overflowX: "auto", WebkitOverflowScrolling: "touch", scrollbarWidth: "none" }}>
        {steps.map((s, i) => {
          const active = step === i + 1;
          const done = completedSteps.includes(i + 1);
          return (
            <motion.button key={s} onClick={() => onStep(i + 1)}
              whileHover={{ background: active ? `${colors.primary}08` : `${colors.primary}04` }}
              whileTap={{ scale: 0.97 }}
              style={{
                flex: "1 1 0", minWidth: isMobile ? "58px" : "68px",
                padding: isMobile ? "0.55rem 0.4rem" : "0.7rem 0.5rem",
                background: active ? `${colors.primary}08` : "none",
                border: "none", cursor: "pointer",
                display: "flex", flexDirection: "column",
                alignItems: "center", gap: "0.25rem",
                position: "relative",
              }}
            >
              <motion.div
                animate={{
                  scale: active ? 1.1 : 1,
                  background: active ? colors.primary : done ? colors.success : palette.slate200,
                }}
                transition={{ duration: 0.3 }}
                style={{
                  width: isMobile ? "24px" : "28px", height: isMobile ? "24px" : "28px",
                  borderRadius: radius.md,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: "0.7rem", fontWeight: typography.fontWeight.bold,
                  color: active || done ? colors.textInverse : colors.textSecondary,
                  boxShadow: active ? `0 2px 10px ${colors.primary}35` : "none",
                }}
              >
                {done ? "✓" : i + 1}
              </motion.div>
              <div style={{
                fontSize: isMobile ? "0.48rem" : "0.56rem",
                color: active ? colors.primary : done ? colors.success : colors.textSecondary,
                textTransform: "uppercase", fontWeight: active ? typography.fontWeight.bold : typography.fontWeight.normal,
                whiteSpace: "nowrap", letterSpacing: typography.letterSpacing.wide,
                fontFamily: typography.fontFamily.body,
              }}>{s}</div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
});

// ─── INFO CHIP ──────────────────────────────────────────────────────────────
export const InfoChip = memo(function InfoChip({ label, value, color }) {
  return (
    <div style={{
      background: `${color}06`, border: `1px solid ${color}20`,
      borderRadius: radius.md, padding: `${spacing[2]} ${spacing[2.5]}`,
      transition: `all ${transitions.normal}`,
    }}>
      <div style={{
        fontSize: "0.5rem", color: colors.textSecondary, letterSpacing: typography.letterSpacing.widest,
        textTransform: "uppercase", marginBottom: spacing[0.5], fontWeight: typography.fontWeight.semibold,
      }}>{label}</div>
      <div style={{
        fontSize: typography.fontSize.base, fontWeight: typography.fontWeight.bold,
        color, fontFamily: typography.fontFamily.body,
      }}>{value}</div>
    </div>
  );
});

// ─── PRIORITY BADGE ─────────────────────────────────────────────────────────
export const PriorityBadge = memo(function PriorityBadge({ priority }) {
  const cfg = {
    HIGH: { bg: colors.successLight, color: colors.success },
    MEDIUM: { bg: colors.warningLight, color: colors.warning },
    STORAGE: { bg: `${colors.textSecondary}10`, color: colors.textSecondary },
  }[priority] || {};

  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: spacing[1.5],
      padding: `${spacing[1]} ${spacing[3]}`, borderRadius: radius.full,
      background: cfg.bg, border: `1px solid ${cfg.color}20`,
    }}>
      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: cfg.color }} />
      <span style={{
        fontSize: "0.58rem", color: cfg.color, fontWeight: typography.fontWeight.bold,
        letterSpacing: typography.letterSpacing.wider,
      }}>{priority === "STORAGE" ? "STORAGE FOCUS" : `${priority} PRIORITY`}</span>
    </div>
  );
});

// ─── DESIGN ROW ─────────────────────────────────────────────────────────────
export const DesignRow = memo(function DesignRow({ label, value, note }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between", alignItems: "flex-start",
      padding: `${spacing[2.5]} ${spacing[3]}`, borderBottom: `1px solid ${colors.borderLight}`,
      gap: spacing[2],
    }}>
      <div>
        <div style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary }}>{label}</div>
        {note && <div style={{ fontSize: "0.6rem", color: colors.textMuted, marginTop: "0.1rem" }}>{note}</div>}
      </div>
      <div style={{
        fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold,
        color: colors.primary, textAlign: "right", flexShrink: 0,
        fontFamily: typography.fontFamily.body,
      }}>{value}</div>
    </div>
  );
});

// ─── TOOLTIP ────────────────────────────────────────────────────────────────
export const Tooltip = memo(function Tooltip({ children, content, position = "top" }) {
  const [visible, setVisible] = useState(false);
  return (
    <span style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={() => setVisible(true)} onMouseLeave={() => setVisible(false)}>
      {children}
      <AnimatePresence>
        {visible && (
          <motion.div
            initial={{ opacity: 0, y: position === "top" ? 4 : -4, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: position === "top" ? 4 : -4, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            style={{
              position: "absolute",
              [position === "top" ? "bottom" : "top"]: "calc(100% + 8px)",
              left: "50%", transform: "translateX(-50%)",
              background: palette.slate900, color: colors.textInverse,
              fontSize: "0.65rem", padding: `${spacing[1.5]} ${spacing[2.5]}`,
              borderRadius: radius.md, whiteSpace: "nowrap", zIndex: zIndex.tooltip,
              boxShadow: shadows.xl, fontWeight: typography.fontWeight.normal,
              fontFamily: typography.fontFamily.body, lineHeight: 1.4,
              pointerEvents: "none",
            }}>{content}</motion.div>
        )}
      </AnimatePresence>
    </span>
  );
});
