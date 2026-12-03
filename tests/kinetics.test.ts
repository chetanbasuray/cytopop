import { expect, test } from "bun:test";
import { kinetics, summarise } from "../src/core/kinetics";

test("bins by time and takes the statistic per bin", () => {
  const time = [0, 1, 2, 3, 10, 11, 12, 13];
  const vals = Float32Array.from([1, 1, 3, 3, 10, 10, 30, 30]);
  const s = kinetics(time, vals, "median", 5);
  expect(s.start).toBe(0);
  expect(Array.from(s.counts)).toEqual([4, 0, 4]);
  expect(s.values[0]).toBe(2);
  expect(s.values[1]).toBeNaN();
  expect(s.values[2]).toBe(20);
});

test("respects the mask and skips NaN times", () => {
  const s = kinetics([0, 1, NaN, 2], Float32Array.from([5, 7, 100, 100]), "mean", 10, Uint8Array.from([1, 1, 1, 0]));
  expect(Array.from(s.counts)).toEqual([2]);
  expect(s.values[0]).toBe(6);
});

test("empty input or bad width gives an empty series", () => {
  expect(kinetics([], new Float32Array(0), "median", 1).values.length).toBe(0);
  expect(kinetics([1, 2], Float32Array.from([1, 2]), "median", 0).values.length).toBe(0);
});

test("summary: baseline, peak and area above baseline", () => {
  // flat at 1, a triangle peak of 5 in the middle, back to 1; bins of width 1 starting at 0
  const values = Float64Array.from([1, 1, 3, 5, 3, 1, 1, NaN, 1, 1]);
  const r = summarise({ start: 0, width: 1, values, counts: new Uint32Array(10) }, 2);
  expect(r.baseline).toBe(1);
  expect(r.peak).toBe(5);
  expect(r.peakTime).toBe(3.5);
  expect(r.auc).toBeCloseTo(8, 9); // triangle of base 4 and height 4 above baseline
  expect(summarise({ start: 0, width: 1, values: Float64Array.from([NaN]), counts: new Uint32Array(1) }).peak).toBeNaN();
});
