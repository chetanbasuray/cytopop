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
import { useMemo, useRef, useState, type RefObject } from "react";
import { abundanceTable, type AbundanceRow, type Reference } from "../core/abundance";
import { MONO } from "./theme";

const fmt = (v: number) =>
  Number.isFinite(v) ? Number(v.toPrecision(4)).toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "–";
const fmtP = (v: number) => (!Number.isFinite(v) ? "–" : v < 0.0001 ? "< 0.0001" : v.toPrecision(3));

// p can underflow to 0; clamp so its point stays on the plot.
const minusLog10 = (p: number) => -Math.log10(Math.max(p, 1e-300));

function Volcano(props: { rows: AbundanceRow[]; svgRef: RefObject<SVGSVGElement | null>; ratio: string }) {
  const { rows, svgRef } = props;
  const valid = rows.filter((r) => Number.isFinite(r.log2FoldChange) && Number.isFinite(r.p));

  const xVals = valid.map((r) => r.log2FoldChange);
  const yVals = valid.map((r) => minusLog10(r.p));

  const maxX = Math.max(1, ...xVals.map(Math.abs));
  const maxY = Math.max(2, ...yVals);

  const xDomain: [number, number] = [-maxX * 1.1, maxX * 1.1];
  const yDomain: [number, number] = [0, maxY * 1.1];

  const xLeft = 60, xRight = 620, yTop = 20, yBottom = 310;
  const mapX = (v: number) => xLeft + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (xRight - xLeft);
  const mapY = (v: number) => yBottom - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (yBottom - yTop);

  const pCutoff = -Math.log10(0.05);

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 640 360"
      width="100%"
      xmlns="http://www.w3.org/2000/svg"
      fontFamily="sans-serif"
      role="img"
      aria-label="Volcano plot"
    >
      <rect x={0} y={0} width={640} height={360} fill="#fff" />

      {/* Axes */}
      <line x1={xLeft} y1={yTop} x2={xLeft} y2={yBottom} stroke="#bbb" />
      <line x1={xLeft} y1={yBottom} x2={xRight} y2={yBottom} stroke="#bbb" />

      {/* Dashed lines */}
      <line x1={mapX(0)} y1={yTop} x2={mapX(0)} y2={yBottom} stroke="#bbb" strokeDasharray="4 4" />
      <line x1={xLeft} y1={mapY(pCutoff)} x2={xRight} y2={mapY(pCutoff)} stroke="#bbb" strokeDasharray="4 4" />

      {/* X axis ticks and labels */}
      <text x={mapX(xDomain[0])} y={yBottom + 16} fontSize={10} fill="#666" textAnchor="middle">{fmt(xDomain[0])}</text>
      <text x={mapX(0)} y={yBottom + 16} fontSize={10} fill="#666" textAnchor="middle">0</text>
      <text x={mapX(xDomain[1])} y={yBottom + 16} fontSize={10} fill="#666" textAnchor="middle">{fmt(xDomain[1])}</text>
      <text x={(xLeft + xRight) / 2} y={345} fontSize={11} fill="#666" textAnchor="middle">log2 fold change ({props.ratio})</text>

      {/* Y axis ticks and labels */}
      <text x={xLeft - 8} y={mapY(yDomain[0]) + 4} fontSize={10} fill="#666" textAnchor="end">{fmt(yDomain[0])}</text>
      <text x={xLeft - 8} y={mapY(yDomain[1]) + 4} fontSize={10} fill="#666" textAnchor="end">{fmt(yDomain[1])}</text>
      <text x={15} y={(yTop + yBottom) / 2} fontSize={11} fill="#666" textAnchor="middle" transform={`rotate(-90, 15, ${(yTop + yBottom) / 2})`}>-log10 p</text>

      {/* Points */}
      {valid.map((r, i) => {
        const cx = mapX(r.log2FoldChange);
        const cy = mapY(minusLog10(r.p));
        const isSig = r.adjusted < 0.05;
        let fill = "#999";
        if (isSig) {
          fill = r.log2FoldChange > 0 ? "#c0392b" : "#2e6fd8";
        }

        const label = r.population.split("/").pop() ?? r.population;

        return (
          <g key={i}>
            <circle cx={cx} cy={cy} r={4} fill={fill} />
            {isSig && (
              <text x={cx + 6} y={cy - 6} fontSize={10} fill="#222">{label}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function AbundanceDialog(props: {
  table: { header: string[]; rows: (string | number)[][] };
  groupOf: Record<string, string>;
  onExportCsv: (filename: string, header: string[], rows: (string | number)[][]) => void;
  onExportSvg: (svg: string) => void;
  onClose: () => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  const groupNames = useMemo(() => {
    const vals = Object.values(props.groupOf);
    return Array.from(new Set(vals)).sort();
  }, [props.groupOf]);

  const [groupA, setGroupA] = useState<string>(groupNames[0] ?? "");
  const [groupB, setGroupB] = useState<string>(groupNames[1] ?? "");
  const [reference, setReference] = useState<Reference>("parent");

  const rows = useMemo(() => {
    if (!groupB || groupA === groupB) return [];
    return abundanceTable(props.table, props.groupOf, groupA, groupB, reference);
  }, [props.table, props.groupOf, groupA, groupB, reference]);

  const sortedRows = useMemo(() => {
    return [...rows].sort((a, b) => {
      if (!Number.isFinite(a.p)) return 1;
      if (!Number.isFinite(b.p)) return -1;
      return a.p - b.p;
    });
  }, [rows]);

  const hasGroups = groupNames.length >= 2;
  const sameGroup = groupA === groupB && groupA !== "";

  const exportCsv = () => {
    if (rows.length === 0) return;
    const header = [
      "Population", "Group A", "Group B", "Frequency of", "Frequency A", "Frequency B",
      "log2 fold change", "Log odds ratio", "t", "df", "Dispersion", "p", "Adjusted p", "Samples A", "Samples B"
    ];
    const data = rows.map((r) => [
      r.population,
      groupA,
      groupB,
      reference,
      Number.isFinite(r.freqA) ? r.freqA : "",
      Number.isFinite(r.freqB) ? r.freqB : "",
      Number.isFinite(r.log2FoldChange) ? r.log2FoldChange : "",
      Number.isFinite(r.logOdds) ? r.logOdds : "",
      Number.isFinite(r.t) ? r.t : "",
      Number.isFinite(r.df) ? r.df : "",
      Number.isFinite(r.dispersion) ? r.dispersion : "",
      Number.isFinite(r.p) ? r.p : "",
      Number.isFinite(r.adjusted) ? r.adjusted : "",
      r.samplesA,
      r.samplesB,
    ]);
    props.onExportCsv("cytopop-differential-abundance.csv", header, data);
  };

  const exportSvg = () => {
    if (!svgRef.current || rows.length === 0) return;
    const svg = new XMLSerializer().serializeToString(svgRef.current);
    props.onExportSvg(svg);
  };

  const NUM = { fontFamily: MONO, fontVariantNumeric: "tabular-nums" as const };

  return (
    <Dialog open maxWidth="md" fullWidth onClose={props.onClose}>
      <DialogTitle>Differential abundance</DialogTitle>
      <DialogContent>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", pt: 1, mb: 2 }}>
          <TextField select size="small" label="Group A" value={groupA} sx={{ minWidth: 140 }} onChange={(e) => setGroupA(e.target.value)}>
            {groupNames.map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Group B" value={groupB} sx={{ minWidth: 140 }} onChange={(e) => setGroupB(e.target.value)}>
            {groupNames.map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Frequency of" value={reference} sx={{ minWidth: 140 }} onChange={(e) => setReference(e.target.value as Reference)}>
            <MenuItem value="parent">Parent population</MenuItem>
            <MenuItem value="total">All events</MenuItem>
          </TextField>
        </Stack>

        {!hasGroups && (
          <Typography variant="body2">Put samples into at least two groups (Groups, next to Samples) to compare population frequencies.</Typography>
        )}

        {hasGroups && sameGroup && (
          <Typography variant="body2">Choose two different groups.</Typography>
        )}

        {hasGroups && !sameGroup && rows.length === 0 && (
          <Typography variant="body2">Gate at least one population to compare its frequency between groups.</Typography>
        )}

        {hasGroups && !sameGroup && rows.length > 0 && (
          <>
            <Volcano rows={rows} svgRef={svgRef} ratio={`${groupB} / ${groupA}`} />
            <Table size="small" sx={{ mt: 2 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Population</TableCell>
                  <TableCell align="right">{groupA} %</TableCell>
                  <TableCell align="right">{groupB} %</TableCell>
                  <TableCell align="right">log2 FC</TableCell>
                  <TableCell align="right">p</TableCell>
                  <TableCell align="right">Adjusted p</TableCell>
                  <TableCell align="right">Samples</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sortedRows.map((r) => (
                  <TableRow key={r.population}>
                    <TableCell>{r.population}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(r.freqA * 100)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(r.freqB * 100)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmt(r.log2FoldChange)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmtP(r.p)}</TableCell>
                    <TableCell align="right" sx={NUM}>{fmtP(r.adjusted)}</TableCell>
                    <TableCell align="right">{r.samplesA} / {r.samplesB}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              Quasi-binomial test per population: the frequency's log odds between groups, with the variation between samples estimated from the data. p-values are Benjamini-Hochberg adjusted across populations; points coloured where the adjusted p is below 0.05.
            </Typography>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={rows.length === 0} onClick={exportCsv}>Export CSV</Button>
        <Button disabled={rows.length === 0} onClick={exportSvg}>Export SVG</Button>
        <Button variant="contained" onClick={props.onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
