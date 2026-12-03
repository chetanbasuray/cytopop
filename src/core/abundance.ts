import { adjust, tPValue } from "./grouptests";

/** Events of a population (k) out of its reference count (n: parent or all events) in one sample. */
export interface Counts { k: number; n: number }

export interface Abundance {
  freqA: number; // pooled frequency in group A (Σk / Σn)
  freqB: number;
  log2FoldChange: number; // log2(freqB / freqA)
  logOdds: number; // log odds ratio of B against A, the fitted group effect
  t: number;
  df: number;
  p: number;
  dispersion: number; // Pearson χ² / df; 1 means binomial variation, above 1 means extra sample-to-sample variation
}

const NONE: Abundance = { freqA: NaN, freqB: NaN, log2FoldChange: NaN, logOdds: NaN, t: NaN, df: NaN, p: NaN, dispersion: NaN };

/**
 * Tests whether a population's frequency differs between two groups with a quasi-binomial model
 * (logit link, one group term), the same fit as a quasi-binomial GLM on per-sample counts. The
 * dispersion is estimated from the samples, so variation between samples counts against the effect,
 * not only counting noise.
 */
export function quasiBinomial(a: Counts[], b: Counts[]): Abundance {
  const use = (g: Counts[]) => g.filter((c) => c.n > 0 && Number.isFinite(c.k) && c.k >= 0 && c.k <= c.n);
  const ga = use(a), gb = use(b);
  const df = ga.length + gb.length - 2;
  if (!ga.length || !gb.length) return NONE;
  const pooled = (g: Counts[]) => {
    const n = g.reduce((s, c) => s + c.n, 0);
    return { p: g.reduce((s, c) => s + c.k, 0) / n, n };
  };
  const A = pooled(ga), B = pooled(gb);
  const base = { ...NONE, freqA: A.p, freqB: B.p, log2FoldChange: Math.log2(B.p / A.p), df };
  if (df < 1 || A.p <= 0 || A.p >= 1 || B.p <= 0 || B.p >= 1) return base;
  const chi2 = (g: Counts[], p: number) => g.reduce((s, c) => s + (c.k - c.n * p) ** 2 / (c.n * p * (1 - p)), 0);
  const dispersion = (chi2(ga, A.p) + chi2(gb, B.p)) / df;
  const logOdds = Math.log(B.p / (1 - B.p)) - Math.log(A.p / (1 - A.p));
  const se = Math.sqrt(dispersion * (1 / (A.n * A.p * (1 - A.p)) + 1 / (B.n * B.p * (1 - B.p))));
  const t = logOdds / se;
  return { ...base, logOdds, t, p: tPValue(t, df), dispersion };
}

export type Reference = "parent" | "total";

export interface AbundanceRow extends Abundance { population: string; samplesA: number; samplesB: number; adjusted: number }

/**
 * Differential abundance of every gated population between two groups, from the long statistics
 * table (Sample, metadata, Population, Count, ...). k is the population's count, n its parent's count
 * or the sample's event count. p-values are Benjamini-Hochberg adjusted across populations.
 */
export function abundanceTable(
  table: { header: string[]; rows: (string | number)[][] },
  groupOf: Record<string, string>,
  groupA: string,
  groupB: string,
  reference: Reference,
): AbundanceRow[] {
  const pi = table.header.indexOf("Population"), ci = pi + 1;
  // Counts per sample by population path; shortcut: a "/" inside a population name breaks parent lookup.
  const bySample = new Map<string, Map<string, number>>();
  for (const r of table.rows) {
    const s = String(r[0]), path = r[pi], count = r[ci];
    if (typeof path !== "string" || typeof count !== "number") continue;
    if (!bySample.has(s)) bySample.set(s, new Map());
    bySample.get(s)!.set(path, count);
  }
  const paths = [...new Set([...bySample.values()].flatMap((m) => [...m.keys()]))].filter((p) => p !== "All events");
  const countsOf = (group: string, path: string): Counts[] =>
    [...bySample].filter(([s]) => groupOf[s] === group).flatMap(([, m]) => {
      const k = m.get(path);
      const cut = path.lastIndexOf("/");
      const n = reference === "total" || cut < 0 ? m.get("All events") : m.get(path.slice(0, cut));
      return k === undefined || n === undefined ? [] : [{ k, n }];
    });
  const rows = paths.map((population) => {
    const a = countsOf(groupA, population), b = countsOf(groupB, population);
    return { population, samplesA: a.length, samplesB: b.length, ...quasiBinomial(a, b) };
  });
  const adjusted = adjust(rows.map((r) => r.p), "bh");
  return rows.map((r, i) => ({ ...r, adjusted: adjusted[i]! }));
}
