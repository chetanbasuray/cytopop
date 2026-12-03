import * as React from "react";
import {
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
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
import { useMemo, useRef } from "react";
import type { KineticSeries, KineticSummary } from "../core/kinetics";
import { STATS, type ChannelStatKey } from "../core/populations";

export function KineticsDialog(props: {
  samples: string[];
  populations: { id: string; path: string }[];
  channels: { name: string; label: string }[];
  defaultWidth: number;
  compute: (samples: string[], populationId: string, channel: string, stat: ChannelStatKey, width: number) => { name: string; series: KineticSeries; summary: KineticSummary }[];
  onExportCsv: (filename: string, header: string[], rows: (string | number)[][]) => void;
  onExportSvg: (svg: string) => void;
  onClose: () => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);

  const [selectedSamples, setSelectedSamples] = React.useState<string[]>(() => props.samples.slice(0, 1));
  const [populationId, setPopulationId] = React.useState<string>(() => props.populations[0]?.id ?? "");
  const [channel, setChannel] = React.useState<string>(() => props.channels[0]?.name ?? "");
  const [stat, setStat] = React.useState<ChannelStatKey>("median");
  const [width, setWidth] = React.useState<number>(() => Number(props.defaultWidth.toPrecision(3)));

  const channelStatsOptions = STATS.filter((s) => s.per === "channel" && s.key !== "si");

  const results = useMemo(() => {
    // shortcut: caps bins near 2000 so a tiny width cannot freeze the page
    if (selectedSamples.length === 0 || !(width > 0) || width < props.defaultWidth / 20) return [];
    return props.compute(selectedSamples, populationId, channel, stat, width);
  }, [selectedSamples, populationId, channel, stat, width, props.compute]);

  if (!Number.isFinite(props.defaultWidth)) {
    return (
      <Dialog open onClose={props.onClose} maxWidth="lg" fullWidth>
        <DialogTitle>Kinetics</DialogTitle>
        <Box sx={{ p: 3 }}>
          <Typography variant="body2">None of the open samples has a Time parameter.</Typography>
        </Box>
        <DialogActions>
          <Button onClick={props.onClose} variant="contained">
            Close
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  const colors = ["#1976d2", "#d32f2f", "#388e3c", "#f57c00", "#7b1fa2", "#0097a7"];

  const plotArea = { xMin: 60, xMax: 750, yMin: 20, yMax: 280 };
  const xSpan = plotArea.xMax - plotArea.xMin;
  const ySpan = plotArea.yMax - plotArea.yMin;

  const domainX = (() => {
    let min = Infinity;
    let max = -Infinity;
    for (const r of results) {
      const s = r.series;
      if (s.values.length === 0) continue;
      const start = s.start;
      const end = s.start + s.values.length * s.width;
      if (start < min) min = start;
      if (end > max) max = end;
    }
    return Number.isFinite(min) && Number.isFinite(max) ? [min, max] as const : [0, 1] as const;
  })();

  const domainY = (() => {
    const finiteValues: number[] = [];
    for (const r of results) {
      for (const v of r.series.values) {
        if (Number.isFinite(v)) finiteValues.push(v);
      }
    }
    if (finiteValues.length === 0) return [0, 1] as const;
    const min = Math.min(...finiteValues);
    const max = Math.max(...finiteValues);
    const span = max - min;
    const pad = span === 0 ? 1 : span * 0.05;
    return [min - pad, max + pad] as const;
  })();

  const toX = (t: number) => plotArea.xMin + ((t - domainX[0]) / (domainX[1] - domainX[0])) * xSpan;
  const toY = (v: number) => plotArea.yMax - ((v - domainY[0]) / (domainY[1] - domainY[0])) * ySpan;

  const seriesPaths = results.map((r, idx) => {
    const s = r.series;
    const color = colors[idx % colors.length];
    const segments: string[] = [];
    let currentSegment: string[] = [];
    for (let i = 0; i < s.values.length; i++) {
      const v = s.values[i]!;
      if (!Number.isFinite(v)) {
        if (currentSegment.length > 0) {
          segments.push(currentSegment.join(" "));
          currentSegment = [];
        }
      } else {
        const x = toX(s.start + (i + 0.5) * s.width);
        const y = toY(v);
        currentSegment.push(`${x},${y}`);
      }
    }
    if (currentSegment.length > 0) segments.push(currentSegment.join(" "));
    return { color, segments };
  });

  const seriesRows = results.map((r) => [
    r.name,
    Number.isFinite(r.summary.baseline) ? r.summary.baseline.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "\u2013",
    Number.isFinite(r.summary.peak) ? r.summary.peak.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "\u2013",
    Number.isFinite(r.summary.peakTime) ? r.summary.peakTime.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "\u2013",
    Number.isFinite(r.summary.auc) ? r.summary.auc.toLocaleString(undefined, { maximumSignificantDigits: 4 }) : "\u2013",
  ]);

  const seriesCsvRows = results.flatMap((r) => {
    const s = r.series;
    return Array.from(s.values).map((v, i) => [
      r.name,
      props.populations.find((p) => p.id === populationId)?.path ?? "",
      props.channels.find((c) => c.name === channel)?.label ?? "",
      STATS.find((st) => st.key === stat)?.label ?? "",
      s.start + i * s.width,
      s.start + (i + 1) * s.width,
      s.counts[i]!,
      Number.isFinite(v) ? v : "",
    ]);
  });

  const summaryCsvRows = results.map((r) => [
    r.name,
    props.populations.find((p) => p.id === populationId)?.path ?? "",
    props.channels.find((c) => c.name === channel)?.label ?? "",
    STATS.find((st) => st.key === stat)?.label ?? "",
    Number.isFinite(r.summary.baseline) ? r.summary.baseline : "",
    Number.isFinite(r.summary.peak) ? r.summary.peak : "",
    Number.isFinite(r.summary.peakTime) ? r.summary.peakTime : "",
    Number.isFinite(r.summary.auc) ? r.summary.auc : "",
  ]);

  return (
    <Dialog open onClose={props.onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Kinetics</DialogTitle>
      <Box sx={{ p: 2 }}>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", mb: 2 }}>
          <Autocomplete
            multiple
            options={props.samples}
            value={selectedSamples}
            onChange={(_e, v) => setSelectedSamples(v)}
            renderInput={(params) => (
              <TextField {...params} label="Samples" size="small" sx={{ minWidth: 260 }} />
            )}
          />
          <TextField
            select
            label="Population"
            value={populationId}
            onChange={(e) => setPopulationId(e.target.value)}
            size="small"
            sx={{ minWidth: 180 }}
          >
            {props.populations.map((p) => (
              <MenuItem key={p.id} value={p.id}>
                {p.path}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            size="small"
            sx={{ minWidth: 160 }}
          >
            {props.channels.map((c) => (
              <MenuItem key={c.name} value={c.name}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            label="Statistic"
            value={stat}
            onChange={(e) => setStat(e.target.value as ChannelStatKey)}
            size="small"
          >
            {channelStatsOptions.map((s) => (
              <MenuItem key={s.key} value={s.key}>
                {s.label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            type="number"
            label="Bin width"
            value={width}
            onChange={(e) => setWidth(Number(e.target.value))}
            size="small"
            sx={{ width: 140 }}
            slotProps={{ htmlInput: { min: 0 } }}
            helperText="Time units"
          />
        </Stack>

        {results.length === 0 ? (
          <Typography variant="body2">Choose at least one sample and a bin width of at least {Number((props.defaultWidth / 20).toPrecision(3))}.</Typography>
        ) : (
          <>
            <svg
              ref={svgRef}
              viewBox="0 0 800 320"
              width="100%"
              xmlns="http://www.w3.org/2000/svg"
              style={{ fontFamily: "sans-serif", fontSize: 11 }}
            >
              <rect width="800" height="320" fill="#fff" />
              {seriesPaths.map((sp, idx) => (
                <g key={idx}>
                  {sp.segments.map((seg, segIdx) => (
                    <polyline
                      key={segIdx}
                      points={seg}
                      stroke={sp.color}
                      fill="none"
                      strokeWidth={1.5}
                    />
                  ))}
                </g>
              ))}
              <line x1={plotArea.xMin} y1={plotArea.yMin} x2={plotArea.xMin} y2={plotArea.yMax} stroke="#999" />
              <line x1={plotArea.xMin} y1={plotArea.yMax} x2={plotArea.xMax} y2={plotArea.yMax} stroke="#999" />
              <text x={56} y={toY(domainY[0]) + 4} textAnchor="end">
                {domainY[0].toLocaleString(undefined, { maximumSignificantDigits: 4 })}
              </text>
              <text x={56} y={toY(domainY[1]) + 4} textAnchor="end">
                {domainY[1].toLocaleString(undefined, { maximumSignificantDigits: 4 })}
              </text>
              <text x={plotArea.xMin} y={296} textAnchor="start">
                {domainX[0].toLocaleString(undefined, { maximumSignificantDigits: 4 })}
              </text>
              <text x={plotArea.xMax} y={296} textAnchor="end">
                {domainX[1].toLocaleString(undefined, { maximumSignificantDigits: 4 })}
              </text>
              <text x={405} y={312} textAnchor="middle">
                Time
              </text>
              {results.map((r, idx) => (
                <g key={idx}>
                  <rect x={600} y={30 + idx * 18} width={12} height={3} fill={colors[idx % colors.length]} />
                  <text x={616} y={34 + idx * 18}>
                    {r.name}
                  </text>
                </g>
              ))}
            </svg>

            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Sample</TableCell>
                  <TableCell align="right">Baseline</TableCell>
                  <TableCell align="right">Peak</TableCell>
                  <TableCell align="right">Peak time</TableCell>
                  <TableCell align="right">Area above baseline</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {seriesRows.map((row, idx) => (
                  <TableRow key={idx}>
                    <TableCell>{row[0]}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>{row[1]}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>{row[2]}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>{row[3]}</TableCell>
                    <TableCell align="right" sx={{ fontVariantNumeric: "tabular-nums" }}>{row[4]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <Typography variant="caption" color="text.secondary">
              Baseline is the mean of the first tenth of the bins. Area is the area between the curve and the baseline, over time; it is negative where the curve drops below the baseline.
            </Typography>
          </>
        )}
      </Box>
      <DialogActions>
        <Button onClick={() => props.onExportCsv("cytopop-kinetics.csv", ["Sample", "Population", "Channel", "Statistic", "Bin start", "Bin end", "Events", "Value"], seriesCsvRows)} disabled={results.length === 0}>
          Export series CSV
        </Button>
        <Button onClick={() => props.onExportCsv("cytopop-kinetics-summary.csv", ["Sample", "Population", "Channel", "Statistic", "Baseline", "Peak", "Peak time", "Area above baseline"], summaryCsvRows)} disabled={results.length === 0}>
          Export summary CSV
        </Button>
        <Button onClick={() => svgRef.current && props.onExportSvg(new XMLSerializer().serializeToString(svgRef.current!))} disabled={results.length === 0}>
          Export SVG
        </Button>
        <Button onClick={props.onClose} variant="contained">
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}
