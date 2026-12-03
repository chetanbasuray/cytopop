import { channelStats, type ChannelStatKey } from "./populations";

/** A statistic of one channel in consecutive time bins; bins with no events are NaN. */
export interface KineticSeries {
  start: number; // time of the first bin's left edge
  width: number; // bin width, in the time parameter's units
  values: Float64Array; // statistic per bin
  counts: Uint32Array; // events per bin
}

/** Bins events by time and computes `stat` of `values` in each bin. */
export function kinetics(time: ArrayLike<number>, values: Float32Array, stat: ChannelStatKey, width: number, mask?: Uint8Array, pct = 50): KineticSeries {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < time.length; i++) {
    const t = time[i]!;
    if ((!mask || mask[i]) && Number.isFinite(t)) {
      if (t < lo) lo = t;
      if (t > hi) hi = t;
    }
  }
  if (!(width > 0) || lo > hi) return { start: 0, width: width > 0 ? width : 1, values: new Float64Array(0), counts: new Uint32Array(0) };
  const bins = Math.floor((hi - lo) / width) + 1;
  const members: number[][] = Array.from({ length: bins }, () => []);
  for (let i = 0; i < time.length; i++) {
    const t = time[i]!;
    if ((!mask || mask[i]) && Number.isFinite(t)) members[Math.floor((t - lo) / width)]!.push(i);
  }
  const counts = Uint32Array.from(members, (m) => m.length);
  const out = Float64Array.from(members, (m) => (m.length ? channelStats(Float32Array.from(m, (i) => values[i]!), undefined, pct)[stat] : NaN));
  return { start: lo, width, values: out, counts };
}

/** Baseline (mean of the first `baselineBins` bins with a value), peak and area under the curve above baseline. */
export interface KineticSummary {
  baseline: number;
  peak: number;
  peakTime: number; // centre of the peak bin
  auc: number; // trapezoidal area of (value − baseline) over time, skipping empty bins
}

export function summarise(s: KineticSeries, baselineBins = Math.max(1, Math.round(s.values.length / 10))): KineticSummary {
  const pts: [number, number][] = [];
  s.values.forEach((v, i) => Number.isFinite(v) && pts.push([s.start + (i + 0.5) * s.width, v]));
  if (!pts.length) return { baseline: NaN, peak: NaN, peakTime: NaN, auc: NaN };
  const base = pts.slice(0, baselineBins);
  const baseline = base.reduce((a, [, v]) => a + v, 0) / base.length;
  let [peakTime, peak] = pts[0]!;
  for (const [t, v] of pts) if (v > peak) [peakTime, peak] = [t, v];
  let auc = 0;
  for (let i = 1; i < pts.length; i++) auc += ((pts[i]![1] + pts[i - 1]![1]) / 2 - baseline) * (pts[i]![0] - pts[i - 1]![0]);
  return { baseline, peak, peakTime, auc };
}
