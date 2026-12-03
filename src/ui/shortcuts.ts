import type { Tool } from "./model";
import type { PlotStyle } from "./plot";

export type Action =
  | "open" | "openWorkspace" | "save" | "undo" | "redo" | "prev" | "next" | "help"
  | `tool:${Tool}` | `style:${PlotStyle}`;

export type Binding = { action: Action; label: string; key: string; mod?: boolean; shift?: boolean; alt?: boolean };

// Browser shortcuts that pages cannot or should not take (new tab, close, print, find, address bar, bookmarks) are left alone.
// Single keys only fire outside text fields, menus and dialogs.
export const BINDINGS: Binding[] = [
  { action: "open", label: "Open files", key: "o", mod: true },
  { action: "openWorkspace", label: "Open workspace", key: "o", mod: true, alt: true },
  { action: "save", label: "Save workspace", key: "s", mod: true },
  { action: "undo", label: "Undo", key: "z", mod: true },
  { action: "redo", label: "Redo", key: "z", mod: true, shift: true },
  { action: "redo", label: "Redo", key: "y", mod: true },
  { action: "prev", label: "Previous sample", key: "[" },
  { action: "next", label: "Next sample", key: "]" },
  { action: "tool:none", label: "Pointer", key: "v" },
  { action: "tool:rect", label: "Rectangle gate", key: "r" },
  { action: "tool:polygon", label: "Polygon gate", key: "p" },
  { action: "tool:ellipse", label: "Ellipse gate", key: "e" },
  { action: "tool:quad", label: "Quadrant gate", key: "q" },
  { action: "tool:hinge", label: "Hinged quadrant gate", key: "h" },
  { action: "tool:divider", label: "Divider gate", key: "d" },
  { action: "tool:range", label: "Range gate (histograms)", key: "g" },
  { action: "style:density", label: "Density plot", key: "1" },
  { action: "style:dot", label: "Dot plot", key: "2" },
  { action: "style:contour5", label: "Contour 5% plot", key: "3" },
  { action: "style:contour10", label: "Contour 10% plot", key: "4" },
  { action: "style:contour2", label: "Contour 2% plot", key: "5" },
  { action: "style:contourLog", label: "Contour log plot", key: "6" },
  { action: "help", label: "Keyboard shortcuts", key: "?" },
];

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

type Keys = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">;

/** The action a key press triggers: Cmd on macOS, Ctrl elsewhere. */
export function actionFor(e: Keys, mac = isMac): Action | null {
  const mod = mac ? e.metaKey : e.ctrlKey;
  const other = mac ? e.ctrlKey : e.metaKey;
  if (other) return null;
  for (const b of BINDINGS) {
    if (!!b.mod !== mod || !!b.alt !== e.altKey) continue;
    // Option changes e.key on macOS, so alt bindings match the physical key.
    const hit = b.alt ? e.code === `Key${b.key.toUpperCase()}` : e.key.toLowerCase() === b.key;
    // Shift only distinguishes modifier bindings; "?" needs Shift on most layouts.
    if (hit && (!b.mod || !!b.shift === e.shiftKey)) return b.action;
  }
  return null;
}

/** "⌘⌥O" on macOS, "Ctrl+Alt+O" elsewhere. */
export function keyLabel(b: Binding, mac = isMac): string {
  const key = b.key.toUpperCase();
  if (mac) return `${b.mod ? "⌘" : ""}${b.alt ? "⌥" : ""}${b.shift ? "⇧" : ""}${key}`;
  return [b.mod && "Ctrl", b.alt && "Alt", b.shift && "Shift", key].filter(Boolean).join("+");
}

/** Label of the first binding for an action, for menus. */
export function shortcutFor(action: Action, mac = isMac): string | undefined {
  const b = BINDINGS.find((x) => x.action === action);
  return b && keyLabel(b, mac);
}

/** Text fields, menus and dialogs keep their own keys. */
export function ownsKeys(target: EventTarget | null): boolean {
  const t = target as HTMLElement | null;
  if (!t || !t.tagName) return false;
  return t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !!t.closest?.('[role="menu"], [role="dialog"], [role="listbox"]');
}
