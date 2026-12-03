import { describe as group, expect, test } from "bun:test";
import { adjust, anova, describe, fPValue, mannWhitney, tPValue, welchT, wilcoxon, zPValue } from "../src/core/grouptests";

// Reference values from SciPy 1.13.1 (ttest_ind equal_var=False; mannwhitneyu and wilcoxon asymptotic with
// continuity correction; f_oneway).
const a = [5.1, 4.9, 6.2, 5.8, 6.0, 5.5];
const b = [6.8, 7.1, 6.5, 7.9, 7.2];
const c = [5.9, 6.1, 6.4, 6.0, 6.6, 6.3, 5.7];

group("distributions", () => {
  test("t, F and normal p-values", () => {
    expect(tPValue(2.5, 7.3)).toBeCloseTo(0.039650234665600415, 10);
    expect(fPValue(3.1, 2, 15)).toBeCloseTo(0.07467332435375194, 10);
    expect(zPValue(3.3)).toBeCloseTo(0.0009668482847675552, 8);
  });
});

group("tests", () => {
  test("Welch t-test", () => {
    const r = welchT(a, b);
    expect(r.statistic).toBeCloseTo(-4.829778521151904, 10);
    expect(r.df!).toBeCloseTo(8.555204062236946, 10);
    expect(r.p).toBeCloseTo(0.001078973279941107, 10);
    expect(welchT([1], b).p).toBeNaN();
  });

  test("Mann-Whitney U, with and without ties", () => {
    const r = mannWhitney(a, b);
    expect(r.statistic).toBe(0);
    expect(r.p).toBeCloseTo(0.008113117265565777, 7);
    const t = mannWhitney([1, 2, 2, 3, 4], [2, 2, 3, 5, 5, 6]);
    expect(t.statistic).toBe(7.5);
    expect(t.p).toBeCloseTo(0.1887222833325075, 7);
    expect(mannWhitney([], b).p).toBeNaN();
    expect(mannWhitney([1, 1], [1, 1]).p).toBe(1);
  });

  test("Wilcoxon signed-rank on pairs", () => {
    const r = wilcoxon([10.2, 11.5, 9.8, 12.1, 10.9, 11.3, 10.0], [11.0, 12.4, 10.1, 13.0, 11.8, 11.2, 10.9]);
    expect(r.statistic).toBe(1);
    expect(r.p).toBeCloseTo(0.03142434652178249, 7);
    expect(wilcoxon([1, 2], [1]).p).toBeNaN();
    expect(wilcoxon([1, 2], [1, 2]).p).toBeNaN();
  });

  test("one-way ANOVA", () => {
    const r = anova([a, b, c]);
    expect(r.statistic).toBeCloseTo(15.941263258633064, 9);
    expect(r.df).toBe(2);
    expect(r.df2).toBe(15);
    expect(r.p).toBeCloseTo(0.00019413412534930607, 10);
    expect(anova([a]).p).toBeNaN();
  });
});

group("multiple testing", () => {
  const p = [0.01, 0.04, 0.03, 0.2];
  test("Holm, Benjamini-Hochberg, Bonferroni, none", () => {
    expect(adjust(p, "holm")).toEqual([0.04, 0.09, 0.09, 0.2].map((x) => expect.closeTo(x, 12)) as unknown as number[]);
    expect(adjust(p, "bh")).toEqual([0.04, 0.16 / 3, 0.16 / 3, 0.2].map((x) => expect.closeTo(x, 12)) as unknown as number[]);
    expect(adjust(p, "bonferroni")).toEqual([0.04, 0.16, 0.12, 0.8]);
    expect(adjust([0.5, NaN], "none")).toEqual([0.5, NaN]);
    expect(adjust([0.4, NaN, 0.3], "bonferroni")).toEqual([0.8, NaN, 0.6]);
  });
});

group("describe", () => {
  test("summary with quartiles", () => {
    const d = describe([4, 1, 3, 2, NaN]);
    expect(d).toMatchObject({ n: 4, mean: 2.5, median: 2.5, q1: 1.75, q3: 3.25, min: 1, max: 4 });
    expect(d.sd).toBeCloseTo(1.2909944487358056, 12);
    expect(describe([]).mean).toBeNaN();
    expect(describe([7]).sd).toBeNaN();
  });
});
