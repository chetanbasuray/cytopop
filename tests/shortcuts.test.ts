import { describe, expect, test } from "bun:test";
import { actionFor, BINDINGS, keyLabel, shortcutFor } from "../src/ui/shortcuts";

const press = (key: string, extra: Partial<{ code: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) =>
  ({ key, code: extra.code ?? "", metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...extra });

describe("shortcuts", () => {
  test("Cmd on macOS, Ctrl elsewhere", () => {
    expect(actionFor(press("o", { metaKey: true }), true)).toBe("open");
    expect(actionFor(press("o", { ctrlKey: true }), true)).toBeNull();
    expect(actionFor(press("o", { ctrlKey: true }), false)).toBe("open");
    expect(actionFor(press("o", { metaKey: true }), false)).toBeNull();
  });

  test("shift and alt pick distinct bindings", () => {
    expect(actionFor(press("z", { metaKey: true }), true)).toBe("undo");
    expect(actionFor(press("Z", { metaKey: true, shiftKey: true }), true)).toBe("redo");
    expect(actionFor(press("y", { ctrlKey: true }), false)).toBe("redo");
    // Option+O types "ø" on macOS; the physical key still matches.
    expect(actionFor(press("ø", { metaKey: true, altKey: true, code: "KeyO" }), true)).toBe("openWorkspace");
  });

  test("single keys need no modifier and ignore shift", () => {
    expect(actionFor(press("r"), true)).toBe("tool:rect");
    expect(actionFor(press("R", { shiftKey: true }), true)).toBe("tool:rect");
    expect(actionFor(press("?", { shiftKey: true }), false)).toBe("help");
    expect(actionFor(press("2"), false)).toBe("style:dot");
    expect(actionFor(press("r", { metaKey: true }), true)).toBeNull(); // Cmd+R stays reload
    expect(actionFor(press("x"), true)).toBeNull();
  });

  test("labels", () => {
    expect(shortcutFor("openWorkspace", true)).toBe("⌘⌥O");
    expect(shortcutFor("openWorkspace", false)).toBe("Ctrl+Alt+O");
    expect(shortcutFor("redo", false)).toBe("Ctrl+Shift+Z");
    expect(keyLabel(BINDINGS.find((b) => b.action === "next")!, true)).toBe("]");
  });

  test("no two bindings share a key", () => {
    const keys = BINDINGS.map((b) => `${b.mod}|${b.alt}|${b.shift}|${b.key}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
