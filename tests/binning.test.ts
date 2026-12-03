import { describe, expect, test } from "bun:test";
import { probabilityBinning, SIGNIFICANT, subtractHistograms } from "../src/core/binning";

// Deterministic normal values (Box-Muller over mulberry32), so the test never flakes.
function normals(n: number, mean: number, seed: number): Float64Array {
  let s = seed;
  const u = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) + 1) / 4294967297;
  };
  return Float64Array.from({ length: n }, () => mean + Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()));
}

test("same distribution scores below the threshold; a shifted one scores far above it", () => {
  const control = { cols: [normals(20000, 0, 1), normals(20000, 0, 2)] };
  const same = { cols: [normals(20000, 0, 3), normals(20000, 0, 4)] };
  const shifted = { cols: [normals(20000, 1, 5), normals(20000, 0, 6)] };
  const [a, b] = probabilityBinning(control, [same, shifted]);
  expect(a!.bins).toBeGreaterThan(200);
  expect(a!.t).toBeLessThan(SIGNIFICANT);
  expect(a!.positive).toBeLessThan(10); // bin-count noise alone gives a few percent; read it only when t is significant
  expect(b!.t).toBeGreaterThan(10 * SIGNIFICANT);
});

test("positive estimates the share of events outside the control, whatever the scale", () => {
  const ctrl = normals(20000, 0, 7);
  const mixed = Float64Array.from(normals(20000, 0, 8), (v, i) => (i % 10 < 3 ? v + 8 : v)); // 30% far above
  const [r] = probabilityBinning({ cols: [ctrl] }, [{ cols: [mixed] }]);
  expect(r!.positive).toBeGreaterThan(27);
  expect(r!.positive).toBeLessThan(33);
  // Scaling every value by the same monotonic map changes nothing: bins follow the control.
  const [e] = probabilityBinning({ cols: [ctrl.map(Math.exp)] }, [{ cols: [mixed.map(Math.exp)] }]);
  expect(e!.positive).toBeCloseTo(r!.positive, 6);
});

test("masks and undefined values are left out; an empty side gives NaN", () => {
  const ctrl = new Float32Array([1, 2, 3, NaN, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
  const [r, empty] = probabilityBinning({ cols: [ctrl] }, [{ cols: [ctrl] }, { cols: [ctrl], mask: new Uint8Array(ctrl.length) }]);
  expect(r!.bins).toBe(2);
  expect(r!.chi2).toBe(0);
  expect(r!.t).toBe(0);
  expect(empty!.t).toBeNaN();
  const [ties] = probabilityBinning({ cols: [new Float32Array(100).fill(1)] }, [{ cols: [new Float32Array(100).fill(1)] }]);
  expect(ties!.bins).toBe(1);
});

describe("subtractHistograms", () => {
  test("normalises counts and reports the excess", () => {
    const control = Float64Array.from({ length: 1000 }, (_, i) => i % 10); // 0..9, uniform
    const sample = Float64Array.from({ length: 200 }, (_, i) => (i < 140 ? i % 10 : 50)); // 30% moved to 50
    const r = subtractHistograms({ values: control }, { values: sample }, 60);
    expect(r.control.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(r.sample.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
    expect(r.positive).toBeCloseTo(30, 6);
    expect(r.edges.length).toBe(61);
  });
  test("identical histograms have no excess; masks and NaN are dropped", () => {
    const v = Float64Array.from([1, 2, 3, NaN, 100]);
    const r = subtractHistograms({ values: v, mask: Uint8Array.from([1, 1, 1, 1, 0]) }, { values: Float64Array.from([3, 2, 1]) }, 4);
    expect(r.positive).toBe(0);
  });
  test("empty side gives NaN, all-equal values one span", () => {
    expect(subtractHistograms({ values: [] }, { values: [1] }).positive).toBeNaN();
    const r = subtractHistograms({ values: [5, 5] }, { values: [5] }, 3);
    expect(r.control[0]).toBe(1);
    expect(r.positive).toBe(0);
  });
});
