import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { adjust, anova, describe, mannWhitney, welchT, wilcoxon, type Correction, type GroupSummary, type TestResult } from "../core/grouptests";
import { MONO } from "./theme";

type Pair = { a: string; b: string };
type ChartType = "Bar" | "Box" | "Violin" | "Dots";
const CHARTS: { value: ChartType; label: string }[] = [
  { value: "Bar", label: "Bar (mean ± SD)" }, { value: "Box", label: "Box" }, { value: "Violin", label: "Violin" }, { value: "Dots", label: "Dots" },
];

const fmt = (v: number) => (Number.isFinite(v) ? v.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "–");
const fmtP = (p: number) => (p >= 0 && p < 0.0001 ? "< 0.0001" : fmt(p));

const num = (v: number | undefined) => (v !== undefined && Number.isFinite(v) ? v : "");
const COLORS = ["#1976d2", "#d32f2f", "#388e3c", "#f57c00", "#7b1fa2", "#0097a7"];

export function GroupStatsDialog(props: {
  table: { header: string[]; rows: (string | number)[][] };
  groupOf: Record<string, string>;
  onExportCsv: (filename: string, header: string[], rows: (string | number)[][]) => void;
  onExportSvg: (svg: string) => void;
  onExportPng: (png: Blob) => void;
  onClose: () => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  // Parse populations and measures
  const popCol = props.table.header.indexOf("Population");
  const validRows = useMemo(() => {
    if (popCol === -1) return [];
    return props.table.rows.filter((r) => r.length >= props.table.header.length);
  }, [props.table, popCol]);

  const populations = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const row of validRows) {
      const val = String(row[popCol] ?? "");
      if (!seen.has(val)) {
        seen.add(val);
        list.push(val);
      }
    }
    return list;
  }, [validRows, popCol]);

  const measureCols = useMemo(() => {
    if (popCol === -1) return [];
    const start = popCol + 1;
    return props.table.header.slice(start).map((h, i) => ({ name: h, col: start + i }));
  }, [props.table.header, popCol]);

  // State
  const [selectedPop, setSelectedPop] = useState<string>(populations[0] ?? "");
  const [measureName, setMeasureName] = useState<string>(() => {
    const parentIdx = measureCols.findIndex((m) => m.name === "% parent");
    return parentIdx !== -1 ? measureCols[parentIdx]!.name : (measureCols[0]?.name ?? "");
  });
  const [chartType, setChartType] = useState<ChartType>("Bar");
  const [testType, setTestType] = useState<string>("Welch t-test");
  const [correction, setCorrection] = useState<Correction>("holm");

  // Group data extraction
  const groupData = useMemo(() => {
    if (popCol === -1 || !selectedPop || !measureName) return null;
    const measureCol = measureCols.find((m) => m.name === measureName)?.col;
    if (measureCol === undefined) return null;

    const groupsMap = new Map<string, { values: number[]; samples: string[] }>();
    for (const row of validRows) {
      if (String(row[popCol]) !== selectedPop) continue;
      const sampleName = String(row[0]);
      const groupName = props.groupOf[sampleName];
      if (!groupName) continue;

      const val = Number(row[measureCol]);
      if (!Number.isFinite(val)) continue;

      if (!groupsMap.has(groupName)) {
        groupsMap.set(groupName, { values: [], samples: [] });
      }
      const g = groupsMap.get(groupName)!;
      g.values.push(val);
      g.samples.push(sampleName);
    }

    const groupNames = Array.from(groupsMap.keys()).sort();
    return { groupsMap, groupNames };
  }, [validRows, popCol, selectedPop, measureName, measureCols, props.groupOf]);

  // Test options based on group count
  const groupCount = groupData?.groupNames.length ?? 0;
  const hasEnoughGroups = groupCount >= 2;

  const testOptions = useMemo(() => {
    if (groupCount === 2) return ["Welch t-test", "Mann-Whitney U", "Wilcoxon signed-rank (paired)"];
    if (groupCount >= 3) return ["One-way ANOVA with pairwise Welch t-tests", "Pairwise Mann-Whitney U"];
    return [];
  }, [groupCount]);

  const defaultTest = useMemo(() => {
    if (groupCount === 2) return "Welch t-test";
    if (groupCount >= 3) return "One-way ANOVA with pairwise Welch t-tests";
    return "";
  }, [groupCount]);

  // Reset test when group count category changes
  const currentTest = useMemo(() => {
    if (!testOptions.includes(testType)) return defaultTest;
    return testType;
  }, [testType, testOptions, defaultTest]);

  // Compute results
  const results = useMemo(() => {
    if (!groupData || !hasEnoughGroups) return null;

    const { groupsMap, groupNames } = groupData;
    const pairs: Pair[] = [];
    for (let i = 0; i < groupNames.length; i++) {
      for (let j = i + 1; j < groupNames.length; j++) {
        pairs.push({ a: groupNames[i]!, b: groupNames[j]! });
      }
    }

    const useAnova = currentTest.includes("ANOVA");
    const anovaResult = useAnova ? anova(groupNames.map((g) => groupsMap.get(g)!.values)) : null;

    const pairResults: { pair: Pair; raw: TestResult; adjP: number }[] = [];
    const rawPs: number[] = [];

    for (const pair of pairs) {
      const aVals = groupsMap.get(pair.a)!.values;
      const bVals = groupsMap.get(pair.b)!.values;

      let raw: TestResult;
      if (currentTest === "Welch t-test" || currentTest === "One-way ANOVA with pairwise Welch t-tests") {
        raw = welchT(aVals, bVals);
      } else if (currentTest === "Mann-Whitney U" || currentTest === "Pairwise Mann-Whitney U") {
        raw = mannWhitney(aVals, bVals);
      } else if (currentTest === "Wilcoxon signed-rank (paired)") {
        // Pairs samples by name order within each group.
        const byName = (g: { values: number[]; samples: string[] }) =>
          g.samples.map((name, i) => [name, g.values[i]!] as const).sort((x, y) => x[0].localeCompare(y[0])).map(([, v]) => v);
        const ga = groupsMap.get(pair.a)!, gb = groupsMap.get(pair.b)!;
        raw = ga.values.length === gb.values.length ? wilcoxon(byName(ga), byName(gb)) : { statistic: NaN, p: NaN };
      } else {
        raw = { statistic: NaN, p: NaN };
      }

      rawPs.push(raw.p);
      pairResults.push({ pair, raw, adjP: 0 }); // placeholder
    }

    const adjustedPs = adjust(rawPs, correction);
    for (let i = 0; i < pairResults.length; i++) {
      pairResults[i]!.adjP = adjustedPs[i]!;
    }

    return { pairs: pairResults, anovaResult };
  }, [groupData, hasEnoughGroups, currentTest, correction]);

  // Summary stats per group
  const summaries = useMemo(() => {
    if (!groupData) return [];
    return groupData.groupNames.map((g) => ({
      name: g,
      stats: describe(groupData.groupsMap.get(g)!.values),
    }));
  }, [groupData]);

  // Chart data
  const chartData = useMemo(() => {
    if (!groupData || !hasEnoughGroups) return null;
    const allValues = groupData.groupNames.flatMap((g) => groupData.groupsMap.get(g)!.values);
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);

    let yMin = minVal;
    let yMax = maxVal;

    if (chartType === "Bar") {
      if (minVal >= 0) yMin = 0;
      // Include mean + SD for bars
      for (const g of groupData.groupNames) {
        const s = describe(groupData.groupsMap.get(g)!.values);
        if (Number.isFinite(s.mean) && Number.isFinite(s.sd)) {
          yMax = Math.max(yMax, s.mean + s.sd);
          yMin = Math.min(yMin, s.mean - s.sd);
        }
      }
    }

    const padding = (yMax - yMin) * 0.05;
    // Bars of non-negative data keep their zero baseline.
    if (!(chartType === "Bar" && yMin === 0)) yMin -= padding;
    yMax += padding;

    return { groupData, yMin, yMax };
  }, [groupData, hasEnoughGroups, chartType]);

  // Export handlers
  const exportCsv = () => {
    if (!groupData || !hasEnoughGroups) return;
    const rows: (string | number)[][] = [];
    for (const g of groupData.groupNames) {
      const samples = groupData.groupsMap.get(g)!.samples;
      const values = groupData.groupsMap.get(g)!.values;
      for (let i = 0; i < samples.length; i++) {
        rows.push([selectedPop, measureName, g, samples[i]!, values[i]!]);
      }
    }
    props.onExportCsv("cytopop-group-comparison.csv", ["Population", "Statistic", "Group", "Sample", "Value"], rows);
  };

  const exportResultsCsv = () => {
    if (!results || !groupData) return;
    const rows: (string | number)[][] = [];
    for (const pr of results.pairs) {
      rows.push([
        selectedPop,
        measureName,
        currentTest,
        correction,
        `${pr.pair.a} vs ${pr.pair.b}`,
        num(pr.raw.statistic),
        num(pr.raw.df),
        num(pr.raw.p),
        num(pr.adjP),
      ]);
    }
    props.onExportCsv("cytopop-group-tests.csv", ["Population", "Statistic", "Test", "Correction", "Comparison", "Statistic value", "df", "p", "Adjusted p"], rows);
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const svg = new XMLSerializer().serializeToString(svgRef.current);
    props.onExportSvg(svg);
  };

  const exportPng = () => {
    if (!svgRef.current) return;
    const svgStr = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 640;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, 1280, 640);
      canvas.toBlob((blob) => {
        if (blob) props.onExportPng(blob);
      }, "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgStr);
  };

  const NUM = { fontFamily: MONO, fontVariantNumeric: "tabular-nums" as const };

  return (
    <Dialog open maxWidth="md" fullWidth onClose={props.onClose}>
      <DialogTitle>Compare groups</DialogTitle>
      <DialogContent>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", pt: 1, mb: 2 }}>
          <TextField select size="small" label="Population" value={selectedPop} sx={{ minWidth: 180 }} onChange={(e) => setSelectedPop(e.target.value)}>
            {populations.map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Statistic" value={measureName} sx={{ minWidth: 180 }} onChange={(e) => setMeasureName(e.target.value)}>
            {measureCols.map((m) => <MenuItem key={m.name} value={m.name}>{m.name}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Chart" value={chartType} sx={{ minWidth: 120 }} onChange={(e) => setChartType(e.target.value as ChartType)}>
            {CHARTS.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Test" value={currentTest} sx={{ minWidth: 220 }} onChange={(e) => setTestType(e.target.value)}>
            {testOptions.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Correction" value={correction} sx={{ minWidth: 140 }} onChange={(e) => setCorrection(e.target.value as Correction)}>
            {["holm", "bh", "bonferroni", "none"].map((c) => (
              <MenuItem key={c} value={c}>{c === "holm" ? "Holm" : c === "bh" ? "Benjamini-Hochberg" : c === "bonferroni" ? "Bonferroni" : "None"}</MenuItem>
            ))}
          </TextField>
        </Stack>

        {!hasEnoughGroups && (
          <Typography variant="body2">Assign samples to at least two groups (Groups, next to Samples) to compare them.</Typography>
        )}

        {hasEnoughGroups && chartData && (
          <Chart
            svgRef={svgRef}
            groupData={chartData.groupData}
            yMin={chartData.yMin}
            yMax={chartData.yMax}
            measureName={measureName}
            chartType={chartType}
          />
        )}

        {hasEnoughGroups && results && (
          <>
            {results.anovaResult && (
              <Typography variant="body2" sx={{ mt: 2 }}>
                ANOVA: F({fmt(results.anovaResult.df ?? NaN)}, {fmt(results.anovaResult.df2)}) = {fmt(results.anovaResult.statistic)}, p = {fmtP(results.anovaResult.p)}
              </Typography>
            )}
            <Table size="small" sx={{ mt: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Comparison</TableCell>
                  <TableCell align="right">Statistic</TableCell>
                  <TableCell align="right">df</TableCell>
                  <TableCell align="right">p</TableCell>
                  <TableCell align="right">Adjusted p</TableCell>
                  <TableCell>Significant</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {results.pairs.map((pr) => (
                  <TableRow key={`${pr.pair.a}-${pr.pair.b}`}>
                    <TableCell>{pr.pair.a} vs {pr.pair.b}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(pr.raw.statistic)}</TableCell>
                    <TableCell align="right" sx={NUM}>{pr.raw.df !== undefined ? fmt(pr.raw.df) : ""}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmtP(pr.raw.p)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmtP(pr.adjP)}</TableCell>
                    <TableCell>{Number.isNaN(pr.adjP) ? "–" : pr.adjP < 0.05 ? "Yes" : "No"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            {currentTest === "Wilcoxon signed-rank (paired)" && results.pairs.some((pr) => Number.isNaN(pr.raw.p)) && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
                Wilcoxon needs the same number of samples in each group, paired by name order.
              </Typography>
            )}

            <Table size="small" sx={{ mt: 2 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Group</TableCell>
                  <TableCell align="right">n</TableCell>
                  <TableCell align="right">Mean</TableCell>
                  <TableCell align="right">SD</TableCell>
                  <TableCell align="right">Median</TableCell>
                  <TableCell align="right">Q1</TableCell>
                  <TableCell align="right">Q3</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {summaries.map((s) => (
                  <TableRow key={s.name}>
                    <TableCell>{s.name}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.n)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.mean)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.sd)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.median)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.q1)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(s.stats.q3)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}

        <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 2 }}>
          Each point is one sample. p-values are two-sided; the Mann-Whitney and Wilcoxon p-values use the normal approximation with continuity correction. Adjusted p-values correct for the number of comparisons shown.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button disabled={!hasEnoughGroups} onClick={exportCsv}>Export CSV</Button>
        <Button disabled={!hasEnoughGroups} onClick={exportResultsCsv}>Export results CSV</Button>
        <Button disabled={!hasEnoughGroups} onClick={exportSvg}>Export SVG</Button>
        <Button disabled={!hasEnoughGroups} onClick={exportPng}>Export PNG</Button>
        <Button variant="contained" onClick={props.onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

const INK = "#333", MUTED = "#666", AXIS = "#bbb"; // the chart has a white background in both themes

function Chart(props: {
  svgRef: RefObject<SVGSVGElement | null>;
  groupData: { groupsMap: Map<string, { values: number[]; samples: string[] }>; groupNames: string[] };
  yMin: number;
  yMax: number;
  measureName: string;
  chartType: ChartType;
}) {
  const { groupData, yMin, yMax, measureName, chartType } = props;
  const xLeft = 60, xRight = 620, yTop = 20, yBottom = 270;
  const slotW = (xRight - xLeft) / groupData.groupNames.length;
  const slotX = (i: number) => xLeft + i * slotW;
  const mapY = (v: number) => yBottom - ((v - yMin) / (yMax - yMin || 1)) * (yBottom - yTop);
  const points = (values: number[], cx: number, color: string, jitter = false) =>
    values.map((v, i) => <circle key={i} cx={cx + (jitter ? ((i % 5) - 2) * 6 : 0)} cy={mapY(v)} r={3} fill={color} />);

  return (
    <svg ref={props.svgRef} viewBox="0 0 640 320" width="100%" xmlns="http://www.w3.org/2000/svg" fontFamily="sans-serif">
      <rect width={640} height={320} fill="#fff" />
      <line x1={xLeft} y1={yTop} x2={xLeft} y2={yBottom} stroke={AXIS} />
      <line x1={xLeft} y1={yBottom} x2={xRight} y2={yBottom} stroke={AXIS} />
      <text x={xLeft - 6} y={mapY(yMin) + 4} fontSize={10} fill={MUTED} textAnchor="end">{fmt(yMin)}</text>
      <text x={xLeft - 6} y={mapY(yMax) + 4} fontSize={10} fill={MUTED} textAnchor="end">{fmt(yMax)}</text>
      <text x={15} y={(yTop + yBottom) / 2} fontSize={11} fill={MUTED} textAnchor="middle" transform={`rotate(-90, 15, ${(yTop + yBottom) / 2})`}>{measureName}</text>
      {groupData.groupNames.map((g, idx) => {
        const values = groupData.groupsMap.get(g)!.values;
        const cx = slotX(idx) + slotW / 2;
        const color = COLORS[idx % COLORS.length]!;
        const s = describe(values);
        const left = slotX(idx) + slotW * 0.2, right = slotX(idx) + slotW * 0.8;
        let body: ReactNode = null;
        if (chartType === "Bar") {
          const top = mapY(s.mean), base = mapY(Math.max(yMin, Math.min(0, yMax)));
          const lo = mapY(s.mean - (s.sd || 0)), hi = mapY(s.mean + (s.sd || 0));
          body = (
            <>
              <rect x={left} y={Math.min(top, base)} width={right - left} height={Math.abs(base - top)} fill={color} fillOpacity={0.35} stroke={color} />
              <line x1={cx} y1={lo} x2={cx} y2={hi} stroke={INK} />
              <line x1={cx - 6} y1={lo} x2={cx + 6} y2={lo} stroke={INK} />
              <line x1={cx - 6} y1={hi} x2={cx + 6} y2={hi} stroke={INK} />
              {points(values, cx, color, true)}
            </>
          );
        } else if (chartType === "Box") {
          body = (
            <>
              <line x1={cx} y1={mapY(s.min)} x2={cx} y2={mapY(s.max)} stroke={color} />
              <line x1={cx - 8} y1={mapY(s.min)} x2={cx + 8} y2={mapY(s.min)} stroke={color} />
              <line x1={cx - 8} y1={mapY(s.max)} x2={cx + 8} y2={mapY(s.max)} stroke={color} />
              <rect x={left} y={mapY(s.q3)} width={right - left} height={Math.max(1, mapY(s.q1) - mapY(s.q3))} fill="#fff" stroke={color} />
              <line x1={left} y1={mapY(s.median)} x2={right} y2={mapY(s.median)} stroke={color} strokeWidth={2} />
              {points(values, cx, color, true)}
            </>
          );
        } else if (chartType === "Violin" && s.n >= 2) {
          const bw = s.sd > 0 ? 1.06 * s.sd * s.n ** -0.2 : (s.max - s.min) / 10 || 1;
          const lo = s.min - bw, hi = s.max + bw, steps = 40;
          const ys = Array.from({ length: steps + 1 }, (_, i) => lo + ((hi - lo) * i) / steps).filter((y) => y >= yMin && y <= yMax);
          const dens = ys.map((y) => values.reduce((sum, v) => sum + Math.exp(-0.5 * ((v - y) / bw) ** 2), 0));
          const peak = Math.max(...dens) || 1;
          const half = dens.map((d) => (d / peak) * slotW * 0.4);
          const d = ys.map((y, i) => `${i ? "L" : "M"}${cx - half[i]!},${mapY(y)}`).join(" ") + " " +
            ys.map((y, i) => `L${cx + half[i]!},${mapY(y)}`).reverse().join(" ") + " Z";
          body = (
            <>
              <path d={d} fill={color} fillOpacity={0.35} stroke={color} />
              <circle cx={cx} cy={mapY(s.median)} r={4} fill="#fff" stroke={INK} />
            </>
          );
        } else {
          body = (
            <>
              {chartType === "Dots" && <line x1={left} y1={mapY(s.mean)} x2={right} y2={mapY(s.mean)} stroke={INK} />}
              {points(values, cx, color, true)}
            </>
          );
        }
        return (
          <g key={g}>
            {body}
            <text x={cx} y={yBottom + 18} fontSize={11} fill={INK} textAnchor="middle">{g}</text>
          </g>
        );
      })}
    </svg>
  );
}
