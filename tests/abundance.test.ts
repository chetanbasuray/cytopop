import { expect, test } from "bun:test";
import { abundanceTable, quasiBinomial } from "../src/core/abundance";

// Reference: statsmodels 0.14.4 GLM, Binomial family on proportions with var_weights = n, scale = Pearson χ²
// (the same fit as a quasi-binomial GLM); p from Student's t on 4 df (SciPy 1.13.1).
test("quasi-binomial group effect matches the reference fit", () => {
  const a = [{ k: 310, n: 1000 }, { k: 280, n: 1000 }, { k: 355, n: 1100 }];
  const b = [{ k: 505, n: 1000 }, { k: 470, n: 1000 }, { k: 540, n: 1050 }];
  const r = quasiBinomial(a, b);
  expect(r.logOdds).toBeCloseTo(0.8112461329662768, 10);
  expect(r.dispersion).toBeCloseTo(2.2810915517058334, 9);
  expect(r.t).toBeCloseTo(10.090181621817157, 8);
  expect(r.df).toBe(4);
  expect(r.p).toBeCloseTo(0.0005427996564091237, 10);
  expect(r.freqA).toBeCloseTo(945 / 3100, 12);
  expect(r.log2FoldChange).toBeCloseTo(Math.log2(1515 / 3050 / (945 / 3100)), 12);
});

test("empty groups, unusable counts and frequencies of 0 or 1", () => {
  expect(quasiBinomial([], [{ k: 1, n: 2 }]).p).toBeNaN();
  expect(quasiBinomial([{ k: 1, n: 0 }, { k: 5, n: 3 }], [{ k: 1, n: 2 }]).freqA).toBeNaN();
  const zero = quasiBinomial([{ k: 0, n: 10 }, { k: 0, n: 10 }], [{ k: 2, n: 10 }, { k: 3, n: 10 }]);
  expect(zero.freqA).toBe(0);
  expect(zero.p).toBeNaN();
  expect(quasiBinomial([{ k: 3, n: 10 }], [{ k: 5, n: 10 }]).p).toBeNaN(); // no df left for the dispersion
});

test("abundance table reads counts from the statistics table, parent or total reference", () => {
  const header = ["Sample", "Group", "Population", "Count", "% parent", "% total"];
  const row = (s: string, pop: string, count: number) => [s, "", pop, count, 0, 0];
  const sample = (s: string, total: number, lymph: number, cd4: number) =>
    [row(s, "All events", total), row(s, "Lymph", lymph), row(s, "Lymph/CD4+", cd4)];
  const rows = [
    ...sample("a1", 2000, 1000, 310), ...sample("a2", 2000, 1000, 280), ...sample("a3", 2200, 1100, 355),
    ...sample("b1", 2000, 1000, 505), ...sample("b2", 2000, 1000, 470), ...sample("b3", 2100, 1050, 540),
    ["c1", "", "Error: bad file"],
  ];
  const groupOf = { a1: "A", a2: "A", a3: "A", b1: "B", b2: "B", b3: "B" };
  const parent = abundanceTable({ header, rows }, groupOf, "A", "B", "parent");
  expect(parent.map((r) => r.population)).toEqual(["Lymph", "Lymph/CD4+"]);
  const cd4 = parent[1]!;
  expect(cd4).toMatchObject({ samplesA: 3, samplesB: 3 });
  expect(cd4.p).toBeCloseTo(0.0005427996564091237, 10); // same counts as the reference fit above
  expect(parent[0]!.freqA).toBeCloseTo(0.5, 12); // top level populations divide by all events
  expect(cd4.adjusted).toBeGreaterThanOrEqual(cd4.p);
  const total = abundanceTable({ header, rows }, groupOf, "A", "B", "total");
  expect(total[1]!.freqA).toBeCloseTo(945 / 6200, 12);
});
