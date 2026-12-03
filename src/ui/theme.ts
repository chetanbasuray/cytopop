import { createTheme, type Theme, type ThemeOptions } from "@mui/material/styles";
import { createContext } from "react";

declare module "@mui/material/styles" {
  interface Palette {
    gate: Palette["primary"];
    highlight: Palette["primary"];
  }
  interface PaletteOptions {
    gate?: PaletteOptions["primary"];
    highlight?: PaletteOptions["primary"];
  }
}

export const COARSE = "@media (pointer: coarse)";

export const MONO = '"Roboto Mono", ui-monospace, monospace';

// Quiet neutral chrome with a deep teal accent; the density plot carries the colour.
// Gates have their own magenta so they never read as the accent.
const BASE: ThemeOptions = {
  cssVariables: { colorSchemeSelector: "class" },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#00696d", contrastText: "#ffffff" },
        gate: { main: "#c2185b", contrastText: "#ffffff" },
        highlight: { main: "#bf360c", contrastText: "#ffffff" }, // backgating, distinct from the gate colour; 5.6:1 on white
        background: { default: "#f5f7f8", paper: "#ffffff" },
        divider: "rgba(23, 29, 31, 0.10)",
        text: { primary: "#171d1f", secondary: "#4a5457", disabled: "#8a9497" },
      },
    },
    dark: {
      palette: {
        primary: { main: "#7fd3d6", contrastText: "#00373a" },
        gate: { main: "#ff7aa8", contrastText: "#3e0019" },
        highlight: { main: "#ffab40", contrastText: "#3e2000" },
        background: { default: "#0f1213", paper: "#171b1c" },
        divider: "rgba(222, 228, 229, 0.10)",
        text: { primary: "#dee4e5", secondary: "#a3adb0", disabled: "#6b7578" },
      },
    },
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: '"Roboto", system-ui, -apple-system, "Segoe UI", sans-serif',
    button: { textTransform: "none", fontWeight: 500 },
    h1: { fontSize: 20, fontWeight: 500 },
    h2: { fontSize: 14, fontWeight: 500 },
  },
  components: {
    // A clear ring for keyboard focus on everything clickable; text fields keep their own focused outline.
    MuiCssBaseline: {
      styleOverrides: {
        // Plain selectors (not :where) so they outrank ButtonBase's own `outline: 0`.
        "button:focus-visible, a:focus-visible, [role=button]:focus-visible, [role=option]:focus-visible, [role=menuitem]:focus-visible, [role=tab]:focus-visible": {
          outline: "2px solid var(--mui-palette-primary-main)",
          outlineOffset: 2,
        },
      },
    },
    MuiPaper: {
      defaultProps: { variant: "outlined" },
      styleOverrides: { rounded: { borderRadius: 12 } },
    },
    MuiAppBar: { defaultProps: { elevation: 0, color: "inherit" } },
    MuiTooltip: { defaultProps: { arrow: true } },
    MuiTableCell: { styleOverrides: { root: { whiteSpace: "nowrap" } } },
    // Touch screens get 44 to 48 px targets; mouse users keep the compact sizes.
    MuiToggleButton: { styleOverrides: { root: { [COARSE]: { minWidth: 44, minHeight: 44 } } } },
    MuiIconButton: { styleOverrides: { root: { [COARSE]: { minWidth: 44, minHeight: 44 } } } },
    MuiListItemButton: { styleOverrides: { root: { [COARSE]: { minHeight: 44 } } } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { [COARSE]: { minHeight: 44 } } } },
    MuiMenuItem: { styleOverrides: { root: { [COARSE]: { minHeight: 48 } } } },
  },
};

// Every skin is the base plus one override object; components never branch on the skin.
// Text and accents meet WCAG AA on both backgrounds (tests/skins.test.ts checks it).
const CONTRAST: ThemeOptions = {
  colorSchemes: {
    light: {
      palette: {
        primary: { main: "#004a4d", contrastText: "#ffffff" },
        gate: { main: "#9c0f48", contrastText: "#ffffff" },
        highlight: { main: "#8f2600", contrastText: "#ffffff" },
        background: { default: "#ffffff", paper: "#ffffff" },
        divider: "#767676",
        text: { primary: "#000000", secondary: "#2b2b2b", disabled: "#595959" },
      },
    },
    dark: {
      palette: {
        primary: { main: "#8ff3f6", contrastText: "#002022" },
        gate: { main: "#ff9cc2", contrastText: "#3e0019" },
        highlight: { main: "#ffc77a", contrastText: "#3e2000" },
        background: { default: "#000000", paper: "#000000" },
        divider: "#8a8a8a",
        text: { primary: "#ffffff", secondary: "#e0e0e0", disabled: "#a0a0a0" },
      },
    },
  },
  components: {
    MuiOutlinedInput: { styleOverrides: { notchedOutline: { borderColor: "var(--mui-palette-text-secondary)" } } },
  },
};

const small = { defaultProps: { size: "small" } } as const;
const COMPACT: ThemeOptions = {
  spacing: 6,
  typography: { fontSize: 13 },
  components: {
    MuiButton: small, MuiIconButton: small, MuiToggleButton: small, MuiTextField: small, MuiFormControl: small,
    MuiTable: small, MuiChip: small, MuiSwitch: small,
    MuiList: { defaultProps: { dense: true } },
    MuiMenuItem: { defaultProps: { dense: true } },
    MuiToolbar: { defaultProps: { variant: "dense" } },
  },
};

type Plain = Record<string, unknown>;
const isPlain = (v: unknown): v is Plain => typeof v === "object" && v !== null && !Array.isArray(v);
function merge(a: Plain, b: Plain): Plain {
  const out: Plain = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = isPlain(v) && isPlain(out[k]) ? merge(out[k] as Plain, v) : v;
  return out;
}

export type Skin = "standard" | "contrast" | "compact";
export const SKIN_OPTIONS: Record<Skin, ThemeOptions> = {
  standard: BASE,
  contrast: merge(BASE as Plain, CONTRAST as Plain) as ThemeOptions,
  compact: merge(BASE as Plain, COMPACT as Plain) as ThemeOptions,
};
export const SKINS: { id: Skin; label: string; theme: Theme }[] = [
  { id: "standard", label: "Standard", theme: createTheme(SKIN_OPTIONS.standard) },
  { id: "contrast", label: "High contrast", theme: createTheme(SKIN_OPTIONS.contrast) },
  { id: "compact", label: "Compact", theme: createTheme(SKIN_OPTIONS.compact) },
];

const SKIN_KEY = "cytopop-skin";
export function loadSkin(): Skin {
  try {
    const v = localStorage.getItem(SKIN_KEY);
    return SKINS.some((s) => s.id === v) ? (v as Skin) : "standard";
  } catch {
    return "standard";
  }
}
export function saveSkin(skin: Skin) {
  try {
    localStorage.setItem(SKIN_KEY, skin);
  } catch {
    /* per-viewer convenience only */
  }
}

export const SkinContext = createContext<{ skin: Skin; setSkin: (skin: Skin) => void }>({ skin: "standard", setSkin: () => {} });
