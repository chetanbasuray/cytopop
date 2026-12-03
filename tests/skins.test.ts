import { describe, expect, test } from "bun:test";
import { SKIN_OPTIONS, SKINS } from "../src/ui/theme";

// WCAG 2.1 relative luminance and contrast ratio.
const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

type Pal = { primary: { main: string; contrastText: string }; gate: { main: string }; highlight: { main: string }; background: { default: string; paper: string }; text: { primary: string; secondary: string } };

describe("skins", () => {
  for (const s of SKINS) {
    for (const scheme of ["light", "dark"] as const) {
      test(`${s.id} ${scheme} meets WCAG AA`, () => {
        const p = (SKIN_OPTIONS[s.id].colorSchemes as Record<string, { palette: Pal }>)[scheme]!.palette;
        for (const bg of [p.background.default, p.background.paper]) {
          expect(ratio(p.text.primary, bg)).toBeGreaterThanOrEqual(4.5);
          expect(ratio(p.text.secondary, bg)).toBeGreaterThanOrEqual(4.5);
          expect(ratio(p.primary.main, bg)).toBeGreaterThanOrEqual(4.5); // accent text and links
          expect(ratio(p.gate.main, bg)).toBeGreaterThanOrEqual(3); // gate outlines are graphics
          expect(ratio(p.highlight.main, bg)).toBeGreaterThanOrEqual(3);
        }
        expect(ratio(p.primary.main, p.primary.contrastText)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  test("compact keeps the base colours", () => {
    expect(SKIN_OPTIONS.compact.colorSchemes).toEqual(SKIN_OPTIONS.standard.colorSchemes);
    expect(SKIN_OPTIONS.compact.spacing).toBe(6);
  });
});
