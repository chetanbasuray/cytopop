/** Result of comparing one sample with a control by probability binning. */
export interface BinningResult {
  bins: number;
  chi2: number; // χ² between the two binned distributions, on proportions
  t: number; // T(χ): 0 when the samples are alike; above SIGNIFICANT, different at p < 0.01
  positive: number; // % of the sample's events in excess of the control, summed over bins
}

/** T(χ) above which two distributions are different at p < 0.01. */
export const SIGNIFICANT = 4;

type Node = { dim: number; at: number; left: Node; right: Node } | { bin: number };

/** Events (as indices) whose values are all numbers; derived parameters are NaN where undefined. */
function usable(cols: ArrayLike<number>[], mask?: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < (cols[0]?.length ?? 0); i++) {
    if ((!mask || mask[i]) && cols.every((c) => !Number.isNaN(c[i]!))) out.push(i);
  }
  return out;
}

/**
 * Splits the control's events into bins of near-equal count: each split halves a bin at the median
 * of its widest-spread channel, so bins follow the control's distribution on any scale.
 */
function binTree(cols: ArrayLike<number>[], events: number[], perBin: number): { tree: Node; bins: number } {
  let bins = 0;
  const split = (ev: number[]): Node => {
    if (ev.length < 2 * perBin) return { bin: bins++ };
    let dim = 0, best = -1;
    cols.forEach((c, d) => {
      let s = 0, s2 = 0;
      for (const i of ev) { s += c[i]!; s2 += c[i]! * c[i]!; }
      const v = s2 / ev.length - (s / ev.length) ** 2;
      if (v > best) { best = v; dim = d; }
    });
    const c = cols[dim]!;
    const sorted = ev.slice().sort((a, b) => c[a]! - c[b]!);
    const half = sorted.length >> 1;
    const at = c[sorted[half]!]!;
    const left = sorted.filter((i) => c[i]! < at), right = sorted.filter((i) => c[i]! >= at);
    if (!left.length || !right.length) return { bin: bins++ }; // ties: this bin cannot be split further
    return { dim, at, left: split(left), right: split(right) };
  };
  const tree = split(events);
  return { tree, bins };
}

function counts(tree: Node, bins: number, cols: ArrayLike<number>[], events: number[]): Float64Array {
  const out = new Float64Array(bins);
  for (const i of events) {
    let n = tree;
    while (!("bin" in n)) n = cols[n.dim]![i]! < n.at ? n.left : n.right;
    out[n.bin]!++;
  }
  return out;
}

/**
 * Compares each sample with the control on the same channels (one array per channel, in display units).
 * `bins` is the target number of bins; fewer are used when the control has few events.
 */
export function probabilityBinning(
  control: { cols: ArrayLike<number>[]; mask?: Uint8Array },
  samples: { cols: ArrayLike<number>[]; mask?: Uint8Array }[],
  bins = 256,
): BinningResult[] {
  const ctrlEvents = usable(control.cols, control.mask);
  const perBin = Math.max(10, Math.floor(ctrlEvents.length / bins));
  const { tree, bins: b } = binTree(control.cols, ctrlEvents, perBin);
  const ctrl = counts(tree, b, control.cols, ctrlEvents);
  return samples.map((s) => {
    const events = usable(s.cols, s.mask);
    const nc = ctrlEvents.length, ns = events.length;
    if (!nc || !ns) return { bins: b, chi2: NaN, t: NaN, positive: NaN };
    const smp = counts(tree, b, s.cols, events);
    let chi2 = 0, positive = 0;
    for (let k = 0; k < b; k++) {
      const p = ctrl[k]! / nc, q = smp[k]! / ns;
      if (p + q > 0) chi2 += (p - q) ** 2 / (p + q);
      if (q > p) positive += q - p;
    }
    const n = Math.min(nc, ns);
    return { bins: b, chi2, t: Math.max(0, (chi2 - b / n) / (Math.sqrt(b) / n)), positive: 100 * positive };
  });
}

/** Two histograms on shared bins, as fractions of each one's events, and the sample's excess over the control. */
export interface Subtraction {
  edges: Float64Array; // bins + 1 edges, in the values' units
  control: Float64Array; // fraction of the control's events per bin
  sample: Float64Array;
  positive: number; // % of the sample's events above the control, summed over bins where sample > control
}

/**
 * Histogram subtraction: both histograms are normalised to fractions so samples with different
 * event counts compare fairly, then the sample's excess over the control is summed.
 */
export function subtractHistograms(
  control: { values: ArrayLike<number>; mask?: Uint8Array },
  sample: { values: ArrayLike<number>; mask?: Uint8Array },
  bins = 128,
): Subtraction {
  const c = usable([control.values], control.mask).map((i) => control.values[i]!);
  const s = usable([sample.values], sample.mask).map((i) => sample.values[i]!);
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of [...c, ...s]) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!(hi > lo)) hi = lo + 1; // all equal or empty: one usable span so every value lands in bin 0
  const edges = Float64Array.from({ length: bins + 1 }, (_, i) => lo + ((hi - lo) * i) / bins);
  const hist = (vs: number[]) => {
    const h = new Float64Array(bins);
    for (const v of vs) h[Math.min(bins - 1, Math.floor(((v - lo) / (hi - lo)) * bins))]! += 1 / vs.length;
    return h;
  };
  const hc = hist(c);
  const hs = hist(s);
  const positive = c.length && s.length ? 100 * hs.reduce((a, q, i) => a + Math.max(0, q - hc[i]!), 0) : NaN;
  return { edges, control: hc, sample: hs, positive };
}
