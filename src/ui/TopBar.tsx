import Check from "@mui/icons-material/Check";
import DarkModeOutlined from "@mui/icons-material/DarkModeOutlined";
import DownloadOutlined from "@mui/icons-material/DownloadOutlined";
import LightModeOutlined from "@mui/icons-material/LightModeOutlined";
import {
  AppBar, Box, Button, Chip, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Toolbar, Tooltip, Typography,
} from "@mui/material";
import { useColorScheme } from "@mui/material/styles";
import { useContext, useState } from "react";
import type { TransformSpec } from "../core/transforms";
import iconUrl from "./icon.svg";
import { MenuBar, type MenuEntry, type MenuSpec } from "./MenuBar";
import { PLOT_STYLES, SCALES, type PlotStyle } from "./plot";
import { shortcutFor, type Action } from "./shortcuts";
import { SkinContext, SKINS } from "./theme";
import { VERSION } from "./version";

type Mode = "light" | "dark";
// Until someone picks one, the app follows the system setting; MUI saves the pick in localStorage ("mui-mode").
const MODES: { mode: Mode; label: string; icon: React.ReactNode }[] = [
  { mode: "light", label: "Light", icon: <LightModeOutlined fontSize="small" /> },
  { mode: "dark", label: "Dark", icon: <DarkModeOutlined fontSize="small" /> },
];

function ThemeMenu() {
  const { colorScheme, setMode } = useColorScheme();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const current = MODES.find((m) => m.mode === colorScheme) ?? MODES[0]!;
  return (
    <>
      <Tooltip title={`Theme: ${current.label}`}>
        <IconButton aria-label="Theme" onClick={(e) => setAnchor(e.currentTarget)}>
          {current.icon}
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)}>
        {MODES.map((m) => (
          <MenuItem
            key={m.mode}
            selected={m.mode === current.mode}
            onClick={() => {
              setMode(m.mode);
              setAnchor(null);
            }}
          >
            <ListItemIcon>{m.icon}</ListItemIcon>
            <ListItemText>{m.label}</ListItemText>
            {m.mode === current.mode && <Check fontSize="small" sx={{ ml: 2 }} />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

type Kind = TransformSpec["kind"];
const FEEDBACK = "https://github.com/chetanbasuray/cytopop/issues";
const SOURCE = "https://github.com/chetanbasuray/cytopop";

export function TopBar(props: {
  onOpenFiles: () => void;
  onExport: () => void;
  canExport: boolean;
  onSaveTemplate: () => void;
  onSaveWsp: () => void;
  onSaveGating: () => void;
  onExportPackage: () => void;
  onSampleTable: () => void;
  onOpenWorkspace: () => void;
  onShortcuts: () => void;
  onRules: () => void;
  onVersions: () => void;
  onCheckSettings: () => void;
  onClean: () => void;
  onTrack: () => void;
  onCompare: () => void;
  onKinetics: () => void;
  onGroupStats: () => void;
  onAbundance: () => void;
  onNormalise: () => void;
  onExportEvents: () => void;
  onDerive: () => void;
  onGrid: () => void;
  onControls: () => void;
  canGrid: boolean;
  /** Undefined when there is nothing to undo or redo. */
  onUndo?: () => void;
  onRedo?: () => void;
  onCombine: () => void;
  /** Removes the selected population; undefined when none is selected. */
  onRemovePopulation?: () => void;
  plotStyle: PlotStyle;
  mono: boolean;
  onMono: (on: boolean) => void;
  onPlotStyle: (style: PlotStyle) => void;
  /** Undefined while no sample is open; y is undefined for a histogram. */
  scales?: { x: Kind; y?: Kind };
  onScale: (axis: "x" | "y", kind: Kind) => void;
}) {
  const { colorScheme, setMode } = useColorScheme();
  const { skin, setSkin } = useContext(SkinContext);
  const item = (label: string, onClick: (() => void) | undefined, extra: { disabled?: boolean; action?: Action } = {}): MenuEntry =>
    ({ label, onClick: onClick ?? (() => {}), disabled: !onClick || extra.disabled, shortcut: extra.action && shortcutFor(extra.action) });
  const scaleItems = (axis: "x" | "y"): MenuEntry[] => {
    const current = props.scales?.[axis];
    return SCALES.map(([kind, label]) => ({ label, checked: current === kind, disabled: !current, onClick: () => props.onScale(axis, kind) }));
  };
  const histogram = !!props.scales && !props.scales.y;
  const menus: MenuSpec[] = [
    { label: "File", items: [
      item("Open files", props.onOpenFiles, { action: "open" }),
      item("Open workspace", props.onOpenWorkspace, { action: "openWorkspace" }),
      { divider: true },
      item("Save workspace", props.onSaveTemplate, { action: "save" }),
      item("Save as .wsp workspace", props.onSaveWsp),
      item("Save gating template", props.onSaveGating),
      item("Gating versions", props.onVersions),
      { divider: true },
      item("Export statistics as CSV", props.onExport, { disabled: !props.canExport }),
      item("Statistics by sample", props.onSampleTable, { disabled: !props.canExport }),
      item("Export a population's events", props.onExportEvents),
      item("Export package (statistics, plots, gating)", props.onExportPackage, { disabled: !props.canExport }),
    ] },
    { label: "Edit", items: [
      item("Undo", props.onUndo, { action: "undo" }),
      item("Redo", props.onRedo, { action: "redo" }),
      { divider: true },
      item("Combine populations", props.onCombine),
      item("Remove selected population", props.onRemovePopulation),
      { divider: true },
      item("Template rules", props.onRules),
      item("Derived parameters", props.onDerive),
      item("Compensation from controls", props.onControls, { disabled: !props.canGrid }),
    ] },
    { label: "View", items: [
      { header: "Plot" },
      ...PLOT_STYLES.map(([style, label]): MenuEntry => ({ label, shortcut: shortcutFor(`style:${style}`), checked: !histogram && props.plotStyle === style, disabled: histogram, onClick: () => props.onPlotStyle(style) })),
      item("All parameter pairs", props.onGrid, { disabled: !props.canGrid }),
      { header: "Plot colours" },
      { label: "Colour", checked: !props.mono, onClick: () => props.onMono(false) },
      { label: "Black and white", checked: props.mono, onClick: () => props.onMono(true) },
      { header: "X scale" },
      ...scaleItems("x"),
      { header: "Y scale" },
      ...scaleItems("y"),
      { header: "Theme" },
      ...MODES.map((m): MenuEntry => ({ label: m.label, checked: colorScheme === m.mode, onClick: () => setMode(m.mode) })),
      { header: "Skin" },
      ...SKINS.map((s): MenuEntry => ({ label: s.label, checked: skin === s.id, onClick: () => setSkin(s.id) })),
    ] },
    { label: "Analysis", items: [
      item("Check settings across samples", props.onCheckSettings),
      item("Find unstable events", props.onClean),
      item("Track a statistic across runs", props.onTrack),
      { divider: true },
      item("Compare to control", props.onCompare),
      item("Kinetics over time", props.onKinetics),
      item("Compare groups", props.onGroupStats),
      item("Differential abundance", props.onAbundance),
      item("Normalise batches", props.onNormalise),
    ] },
    { label: "Help", items: [
      item("Keyboard shortcuts", props.onShortcuts, { action: "help" }),
      item("Send feedback", () => window.open(FEEDBACK, "_blank", "noreferrer")),
      item("Source code", () => window.open(SOURCE, "_blank", "noreferrer")),
      { divider: true },
      { header: `CytoPop ${VERSION}` },
    ] },
  ];
  return (
    <AppBar position="static" sx={{ borderBottom: 1, borderColor: "divider", bgcolor: "background.paper" }}>
      <Toolbar sx={{ gap: 1, minHeight: { xs: 56, sm: 64 } }}>
        <Box component="img" src={iconUrl} alt="" sx={{ width: 28, height: 28, display: "block" }} />
        <Typography variant="h1" component="h1">CytoPop</Typography>
        <Chip label="Beta" size="small" variant="outlined" sx={{ height: 20, fontSize: 11, color: "text.secondary", mr: 1, flexShrink: 0 }} />
        <Box sx={{ flex: 1, display: "flex", justifyContent: { xs: "flex-end", sm: "flex-start" }, order: { xs: 3, sm: 0 } }}>
          <MenuBar menus={menus} />
        </Box>
        <Button
          variant="outlined"
          startIcon={<DownloadOutlined />}
          onClick={props.onExport}
          disabled={!props.canExport}
          sx={{ display: { xs: "none", sm: "inline-flex" } }}
        >
          Export CSV
        </Button>
        <ThemeMenu />
      </Toolbar>
    </AppBar>
  );
}
