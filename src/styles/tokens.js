/**
 * JalSetu Design System — Premium Visual Language
 * Unified tokens for colors, typography, spacing, shadows, and motion.
 */

// ─── COLOR PALETTE ──────────────────────────────────────────────────────────
export const palette = {
  // Primary — Deep Ocean Blues
  blue900: "#0A3560",
  blue800: "#0F4C81",
  blue700: "#1565C0",
  blue600: "#1976D2",
  blue500: "#2196F3",
  blue400: "#42A5F5",
  blue300: "#90CAF9",
  blue200: "#BBDEFB",
  blue100: "#E3F2FD",
  blue50: "#E8F2FA",

  // Accent — Teal
  teal700: "#00897B",
  teal600: "#00A6A6",
  teal500: "#26C6C6",
  teal400: "#4DD0E1",
  teal300: "#80DEEA",
  teal200: "#B2EBF2",
  teal100: "#E0F7F7",
  teal50: "#F0FFFE",

  // Success — Emerald
  green700: "#2E7D32",
  green600: "#388E3C",
  green500: "#4CAF50",
  green100: "#E8F5E9",
  green50: "#F1F8F1",

  // Warning — Amber
  amber700: "#D97706",
  amber600: "#F59E0B",
  amber500: "#FBBF24",
  amber100: "#FEF3C7",
  amber50: "#FFFBEB",

  // Danger — Rose
  red700: "#C62828",
  red600: "#E53935",
  red500: "#EF5350",
  red100: "#FEE2E2",
  red50: "#FEF2F2",

  // Violet
  violet600: "#6D28D9",
  violet500: "#7C3AED",
  violet100: "#F3E8FF",
  violet50: "#FAF5FF",

  // Neutrals — Slate scale
  white: "#FFFFFF",
  slate50: "#F8FAFC",
  slate100: "#F1F5F9",
  slate200: "#E2E8F0",
  slate300: "#CBD5E1",
  slate400: "#94A3B8",
  slate500: "#64748B",
  slate600: "#475569",
  slate700: "#334155",
  slate800: "#1E293B",
  slate900: "#0F172A",
  slate950: "#020617",
};

// ─── SEMANTIC COLORS ────────────────────────────────────────────────────────
export const colors = {
  primary: palette.blue800,
  primaryHover: palette.blue700,
  primaryLight: palette.blue100,
  primaryDark: palette.blue900,

  accent: palette.teal600,
  accentHover: palette.teal700,
  accentLight: palette.teal100,
  accentDark: palette.teal700,

  success: palette.green700,
  successLight: palette.green100,

  warning: palette.amber700,
  warningLight: palette.amber100,

  danger: palette.red700,
  dangerLight: palette.red100,

  violet: palette.violet600,
  violetLight: palette.violet100,

  bg: palette.slate50,
  surface: palette.white,
  surfaceHover: palette.slate50,
  surfaceActive: palette.slate100,

  border: palette.slate200,
  borderLight: palette.slate100,
  borderFocus: palette.blue400,

  text: palette.slate800,
  textSecondary: palette.slate500,
  textMuted: palette.slate400,
  textInverse: palette.white,

  overlay: "rgba(15, 23, 42, 0.5)",
};

// ─── TYPOGRAPHY ─────────────────────────────────────────────────────────────
export const typography = {
  fontFamily: {
    display: "'Barlow Condensed', 'Inter', sans-serif",
    body: "'IBM Plex Mono', 'SF Mono', 'Fira Code', monospace",
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
  fontSize: {
    xs: "0.65rem",    // 10.4px
    sm: "0.75rem",    // 12px
    base: "0.85rem",  // 13.6px
    md: "0.95rem",    // 15.2px
    lg: "1.15rem",    // 18.4px
    xl: "1.5rem",     // 24px
    "2xl": "2rem",    // 32px
    "3xl": "2.5rem",  // 40px
  },
  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },
  lineHeight: {
    tight: 1.1,
    snug: 1.3,
    normal: 1.5,
    relaxed: 1.7,
  },
  letterSpacing: {
    tight: "-0.02em",
    normal: "0",
    wide: "0.05em",
    wider: "0.08em",
    widest: "0.12em",
  },
};

// ─── SPACING ────────────────────────────────────────────────────────────────
export const spacing = {
  0: "0",
  0.5: "0.125rem",   // 2px
  1: "0.25rem",      // 4px
  1.5: "0.375rem",   // 6px
  2: "0.5rem",       // 8px
  2.5: "0.625rem",   // 10px
  3: "0.75rem",      // 12px
  3.5: "0.875rem",   // 14px
  4: "1rem",         // 16px
  5: "1.25rem",      // 20px
  6: "1.5rem",       // 24px
  8: "2rem",         // 32px
  10: "2.5rem",      // 40px
  12: "3rem",        // 48px
  16: "4rem",        // 64px
};

// ─── BORDER RADIUS ──────────────────────────────────────────────────────────
export const radius = {
  none: "0",
  sm: "6px",
  md: "10px",
  lg: "14px",
  xl: "18px",
  "2xl": "24px",
  full: "9999px",
};

// ─── SHADOWS ────────────────────────────────────────────────────────────────
export const shadows = {
  none: "none",
  xs: "0 1px 2px rgba(15, 23, 42, 0.04)",
  sm: "0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)",
  md: "0 4px 6px -1px rgba(15, 23, 42, 0.07), 0 2px 4px -2px rgba(15, 23, 42, 0.05)",
  lg: "0 10px 15px -3px rgba(15, 23, 42, 0.08), 0 4px 6px -4px rgba(15, 23, 42, 0.04)",
  xl: "0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.06)",
  "2xl": "0 25px 50px -12px rgba(15, 23, 42, 0.18)",
  inner: "inset 0 2px 4px 0 rgba(15, 23, 42, 0.04)",
  focus: "0 0 0 3px rgba(66, 165, 245, 0.25)",
  focusDanger: "0 0 0 3px rgba(239, 83, 80, 0.2)",
  focusSuccess: "0 0 0 3px rgba(76, 175, 80, 0.2)",
  // Glassmorphism
  glass: "0 8px 32px rgba(15, 23, 42, 0.08)",
  glassLg: "0 16px 48px rgba(15, 23, 42, 0.12)",
};

// ─── TRANSITIONS ────────────────────────────────────────────────────────────
export const transitions = {
  fast: "150ms cubic-bezier(0.4, 0, 0.2, 1)",
  normal: "200ms cubic-bezier(0.4, 0, 0.2, 1)",
  slow: "300ms cubic-bezier(0.4, 0, 0.2, 1)",
  spring: "400ms cubic-bezier(0.34, 1.56, 0.64, 1)",
  smooth: "500ms cubic-bezier(0.4, 0, 0.2, 1)",
};

// ─── PRESET STYLES ──────────────────────────────────────────────────────────
// Reusable style objects for common patterns
export const preset = {
  // Card styles
  card: {
    background: colors.surface,
    border: `1px solid ${colors.border}`,
    borderRadius: radius.lg,
    boxShadow: shadows.sm,
    transition: `box-shadow ${transitions.normal}, border-color ${transitions.normal}, transform ${transitions.normal}`,
  },
  cardHover: {
    boxShadow: shadows.md,
    borderColor: `${colors.primary}20`,
  },
  cardElevated: {
    boxShadow: shadows.lg,
  },
  cardInteractive: {
    cursor: "pointer",
    "&:hover": {
      transform: "translateY(-2px)",
      boxShadow: shadows.lg,
    },
  },

  // Button base
  btnBase: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.5rem",
    fontFamily: typography.fontFamily.body,
    fontWeight: typography.fontWeight.semibold,
    fontSize: typography.fontSize.sm,
    lineHeight: typography.lineHeight.tight,
    letterSpacing: typography.letterSpacing.wide,
    borderRadius: radius.md,
    border: "none",
    cursor: "pointer",
    transition: `all ${transitions.normal}`,
    outline: "none",
    whiteSpace: "nowrap",
    userSelect: "none",
  },

  // Input base
  inputBase: {
    width: "100%",
    boxSizing: "border-box",
    fontFamily: typography.fontFamily.body,
    fontSize: typography.fontSize.base,
    lineHeight: typography.lineHeight.normal,
    color: colors.text,
    background: colors.surface,
    border: `1.5px solid ${colors.border}`,
    borderRadius: radius.md,
    padding: "0.75rem 1rem",
    outline: "none",
    transition: `border-color ${transitions.fast}, box-shadow ${transitions.fast}, background ${transitions.fast}`,
    WebkitAppearance: "none",
    MozAppearance: "none",
  },

  // Glassmorphism
  glass: {
    background: "rgba(255, 255, 255, 0.7)",
    backdropFilter: "blur(16px) saturate(180%)",
    WebkitBackdropFilter: "blur(16px) saturate(180%)",
    border: "1px solid rgba(255, 255, 255, 0.3)",
  },
};

// ─── GRADIENTS ──────────────────────────────────────────────────────────────
export const gradients = {
  primary: `linear-gradient(135deg, ${palette.blue900}, ${palette.blue700})`,
  primaryLight: `linear-gradient(135deg, ${palette.blue100}, ${palette.blue50})`,
  accent: `linear-gradient(135deg, ${palette.teal600}, ${palette.teal400})`,
  success: `linear-gradient(135deg, ${palette.green700}, ${palette.green500})`,
  danger: `linear-gradient(135deg, ${palette.red700}, ${palette.red500})`,
  warm: `linear-gradient(135deg, ${palette.amber700}, ${palette.amber500})`,
  hero: `linear-gradient(135deg, ${palette.slate950} 0%, ${palette.blue900} 40%, ${palette.teal700} 100%)`,
  heroSubtle: `linear-gradient(135deg, ${palette.blue50} 0%, ${palette.teal100} 50%, ${palette.slate50} 100%)`,
  mesh: `
    radial-gradient(at 40% 20%, ${palette.blue200}40 0px, transparent 50%),
    radial-gradient(at 80% 0%, ${palette.teal200}30 0px, transparent 50%),
    radial-gradient(at 0% 50%, ${palette.violet100}20 0px, transparent 50%),
    ${palette.slate50}
  `,
};

// ─── Z-INDEX SCALE ──────────────────────────────────────────────────────────
export const zIndex = {
  base: 0,
  dropdown: 10,
  sticky: 20,
  overlay: 30,
  modal: 40,
  popover: 50,
  toast: 60,
  tooltip: 70,
};
