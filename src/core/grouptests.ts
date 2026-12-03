/** Statistical tests for comparing a statistic between sample groups. Two-sided p-values throughout. */

/** ln Γ(x) for x > 0 (Lanczos, g = 7). */
function lnGamma(x: number): number {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0]!;
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i]! / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Continued fraction for the incomplete beta function (modified Lentz). */
function betaCf(a: number, b: number, x: number): number {
  const tiny = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  d = 1 / (Math.abs(d) < tiny ? tiny : d);
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; d = 1 / (Math.abs(d) < tiny ? tiny : d);
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; d = 1 / (Math.abs(d) < tiny ? tiny : d);
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return h;
}

/** Regularised incomplete beta I_x(a, b). */
export function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (front * betaCf(a, b, x)) / a : 1 - (front * betaCf(b, a, 1 - x)) / b;
}

/** Two-sided p for Student's t with df degrees of freedom. */
export function tPValue(t: number, df: number): number {
  if (!Number.isFinite(t)) return Number.isNaN(t) ? NaN : 0;
  return betaInc(df / (df + t * t), df / 2, 0.5);
}

/** Upper-tail p for F with (d1, d2) degrees of freedom. */
export function fPValue(f: number, d1: number, d2: number): number {
  if (Number.isNaN(f)) return NaN;
  if (f <= 0) return 1;
  return betaInc(d2 / (d2 + d1 * f), d2 / 2, d1 / 2);
}

/** Two-sided p for a standard normal z. */
export function zPValue(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  // erfc by Chebyshev fit (Numerical Recipes erfcc), relative error below 1.2e-7.
  const t = 1 / (1 + 0.5 * x);
  const erfc = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
    t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return Math.min(1, erfc);
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const variance = (v: number[]) => {
  const m = mean(v);
  return v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1);
};

export interface TestResult { statistic: number; df?: number; p: number }

/** Welch's unequal-variance t-test. */
export function welchT(a: number[], b: number[]): TestResult {
  if (a.length < 2 || b.length < 2) return { statistic: NaN, df: NaN, p: NaN };
  const va = variance(a) / a.length, vb = variance(b) / b.length;
  const t = (mean(a) - mean(b)) / Math.sqrt(va + vb);
  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  return { statistic: t, df, p: tPValue(t, df) };
}

/** Average ranks (1-based) of values, ties sharing their mean rank; also Σ(t³ − t) over tie groups. */
function ranks(values: number[]): { r: number[]; ties: number } {
  const order = values.map((v, i) => [v, i] as const).sort((x, y) => x[0] - y[0]);
  const r = new Array<number>(values.length);
  let ties = 0;
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
    for (let k = i; k <= j; k++) r[order[k]![1]] = (i + j) / 2 + 1;
    const t = j - i + 1;
    ties += t ** 3 - t;
    i = j + 1;
  }
  return { r, ties };
}

/** Mann-Whitney U (U of the first group), normal approximation with tie and continuity correction. */
export function mannWhitney(a: number[], b: number[]): TestResult {
  const n1 = a.length, n2 = b.length, n = n1 + n2;
  if (!n1 || !n2) return { statistic: NaN, p: NaN };
  const { r, ties } = ranks([...a, ...b]);
  const u = r.slice(0, n1).reduce((s, x) => s + x, 0) - (n1 * (n1 + 1)) / 2;
  const mu = (n1 * n2) / 2;
  const sigma = Math.sqrt(((n1 * n2) / 12) * (n + 1 - ties / (n * (n - 1))));
  if (sigma === 0) return { statistic: u, p: 1 };
  const z = (Math.abs(u - mu) - 0.5) / sigma;
  return { statistic: u, p: z <= 0 ? 1 : zPValue(z) };
}

/** Wilcoxon signed-rank test on pairs (a[i], b[i]); zero differences dropped; statistic is min(W+, W−). */
export function wilcoxon(a: number[], b: number[]): TestResult {
  if (a.length !== b.length) return { statistic: NaN, p: NaN };
  const d = a.map((x, i) => x - b[i]!).filter((x) => x !== 0);
  const n = d.length;
  if (!n) return { statistic: NaN, p: NaN };
  const { r, ties } = ranks(d.map(Math.abs));
  const wPlus = r.reduce((s, x, i) => s + (d[i]! > 0 ? x : 0), 0);
  const w = Math.min(wPlus, (n * (n + 1)) / 2 - wPlus);
  const mu = (n * (n + 1)) / 4;
  const sigma = Math.sqrt((n * (n + 1) * (2 * n + 1)) / 24 - ties / 48);
  if (sigma === 0) return { statistic: w, p: 1 };
  const z = (Math.abs(w - mu) - 0.5) / sigma;
  return { statistic: w, p: z <= 0 ? 1 : zPValue(z) };
}

/** One-way ANOVA F-test; df is the between-groups df, df2 the within-groups df. */
export function anova(groups: number[][]): TestResult & { df2: number } {
  const used = groups.filter((g) => g.length);
  const all = used.flat();
  const k = used.length, n = all.length;
  if (k < 2 || n - k < 1) return { statistic: NaN, df: NaN, df2: NaN, p: NaN };
  const grand = mean(all);
  const between = used.reduce((s, g) => s + g.length * (mean(g) - grand) ** 2, 0);
  const within = used.reduce((s, g) => { const m = mean(g); return s + g.reduce((t, x) => t + (x - m) ** 2, 0); }, 0);
  const f = between / (k - 1) / (within / (n - k));
  return { statistic: f, df: k - 1, df2: n - k, p: fPValue(f, k - 1, n - k) };
}

export type Correction = "holm" | "bh" | "bonferroni" | "none";

/** Adjusts p-values for multiple testing; NaN entries are left out of the family and stay NaN. */
export function adjust(ps: number[], method: Correction): number[] {
  const idx = ps.map((p, i) => [p, i] as const).filter(([p]) => !Number.isNaN(p));
  const m = idx.length;
  const out = ps.map(() => NaN);
  if (method === "none" || method === "bonferroni") {
    for (const [p, i] of idx) out[i] = method === "none" ? p : Math.min(1, p * m);
    return out;
  }
  if (method === "holm") {
    idx.sort((x, y) => x[0] - y[0]);
    let run = 0;
    idx.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, (m - k) * p)); out[i] = run; });
    return out;
  }
  idx.sort((x, y) => y[0] - x[0]);
  let run = 1;
  idx.forEach(([p, i], k) => { run = Math.min(run, (m * p) / (m - k)); out[i] = run; });
  return out;
}

export interface GroupSummary { n: number; mean: number; sd: number; median: number; q1: number; q3: number; min: number; max: number }

/** Descriptive statistics of one group's values (quartiles by linear interpolation). */
export function describe(values: number[]): GroupSummary {
  const v = values.filter(Number.isFinite).sort((x, y) => x - y);
  const n = v.length;
  const q = (p: number) => {
    if (!n) return NaN;
    const h = (n - 1) * p, lo = Math.floor(h);
    return v[lo]! + (h - lo) * ((v[Math.min(lo + 1, n - 1)] ?? v[lo]!) - v[lo]!);
  };
  return { n, mean: n ? mean(v) : NaN, sd: n > 1 ? Math.sqrt(variance(v)) : NaN, median: q(0.5), q1: q(0.25), q3: q(0.75), min: n ? v[0]! : NaN, max: n ? v[n - 1]! : NaN };
}
