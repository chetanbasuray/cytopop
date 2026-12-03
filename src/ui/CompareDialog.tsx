import {
  Autocomplete,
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
import { useTheme } from "@mui/material/styles";
import { useMemo, useState } from "react";
import { SIGNIFICANT, type BinningResult, type Subtraction } from "../core/binning";
import { MONO } from "./theme";

type Row = { name: string; result: BinningResult };

const num = (v: number) => (Number.isFinite(v) ? v.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "–");
const differs = (t: number) => (Number.isFinite(t) ? t > SIGNIFICANT : undefined);
const NUM = { fontFamily: MONO, fontVariantNumeric: "tabular-nums" };

export function CompareDialog(props: {
  samples: string[];
  populations: { id: string; path: string }[];
  channels: { name: string; label: string }[];
  compute: (control: string, populationId: string, channels: string[]) => Row[];
  subtract: (control: string, populationId: string, channel: string, sample: string) => Subtraction;
  onExportCsv: (header: string[], rows: (string | number)[][]) => void;
  onClose: () => void;
}) {
  const [control, setControl] = useState(props.samples[0] ?? "");
  const [population, setPopulation] = useState("all");
  const [channels, setChannels] = useState<string[]>(props.channels[0] ? [props.channels[0].name] : []);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const path = props.populations.find((p) => p.id === population)?.path ?? population;

  const exportCsv = () =>
    rows &&
    props.onExportCsv(
      ["Sample", "Control", "Population", "Channels", "Bins", "Chi squared", "T(chi)", "Different", "% positive"],
      rows.map(({ name, result: r }) => {
        const d = differs(r.t);
        return [name, control, path, channels.join(" / "), r.bins, r.chi2, r.t, d === undefined ? "" : d ? "yes" : "no", r.positive];
      }),
    );

  const sub = useMemo(() => {
    if (picked && rows && channels.length === 1) {
      return props.subtract(control, population, channels[0]!, picked);
    }
    return null;
  }, [control, population, channels, picked, props.subtract]);

  return (
    <Dialog open maxWidth="md" fullWidth onClose={props.onClose}>
      <DialogTitle>Compare to control</DialogTitle>
      <DialogContent>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", pt: 1, mb: 2 }}>
          <TextField select size="small" label="Control" value={control} sx={{ minWidth: 180 }}
            onChange={(e) => { setControl(e.target.value); setRows(null); setPicked(null); }}>
            {props.samples.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Population" value={population} sx={{ minWidth: 180 }}
            onChange={(e) => { setPopulation(e.target.value); setRows(null); setPicked(null); }}>
            {props.populations.map((p) => <MenuItem key={p.id} value={p.id}>{p.path}</MenuItem>)}
          </TextField>
          <Autocomplete
            multiple
            size="small"
            options={props.channels}
            getOptionLabel={(c) => c.label}
            isOptionEqualToValue={(a, b) => a.name === b.name}
            value={props.channels.filter((c) => channels.includes(c.name))}
            onChange={(_, v) => { setChannels(v.map((c) => c.name).slice(-2)); setRows(null); setPicked(null); }}
            renderInput={(params) => <TextField {...params} label="Channels (up to 2)" />}
            sx={{ minWidth: 260, flex: 1 }}
          />
          <Button variant="contained" disabled={!channels.length || !control}
            onClick={() => { setRows(props.compute(control, population, channels)); setPicked(null); }}>
            Compare
          </Button>
        </Stack>
        {rows === null ? (
          <Typography variant="body2">Choose a control, a population and one or two channels, then compare.</Typography>
        ) : (
          <>
            {channels.length === 1 && rows.length > 0 && picked === null && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Click a sample to subtract the control's histogram from it.</Typography>
            )}
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Sample</TableCell>
                  <TableCell align="right">T(χ)</TableCell>
                  <TableCell>Different</TableCell>
                  <TableCell align="right">% positive</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map(({ name, result: r }) => {
                  const d = differs(r.t);
                  return (
                    <TableRow
                      key={name}
                      hover={channels.length === 1 && rows.length > 0}
                      selected={picked === name}
                      sx={{ cursor: channels.length === 1 && rows.length > 0 ? "pointer" : undefined }}
                      onClick={() => { if (channels.length === 1) setPicked(name); }}
                    >
                      <TableCell>{name}</TableCell>
                      <TableCell align="right" sx={NUM}>{num(r.t)}</TableCell>
                      <TableCell>{d === undefined ? "–" : d ? "Yes" : "No"}</TableCell>
                      <TableCell align="right" sx={NUM}>{num(r.positive)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {!rows.length && <Typography variant="body2" sx={{ mt: 1 }}>No other samples to compare.</Typography>}
            {sub && (
              <>
                <Typography variant="subtitle2" sx={{ mt: 2 }}>{picked} minus {control}</Typography>
                <HistogramSubtraction sub={sub} label={`Histogram of ${picked} with ${control} subtracted`} channelLabel={props.channels.find((c) => c.name === channels[0])?.label ?? channels[0]!} />
                <Typography variant="body2" sx={{ mt: 1 }}>
                  {num(sub.positive)}% of {picked}'s events lie above the control (histogram subtraction, both normalised to their event counts).
                </Typography>
              </>
            )}
            <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1 }}>
              Bins follow the control's events ({rows[0]?.result.bins ?? 0} bins). T(χ) above {SIGNIFICANT} means a sample
              differs from the control (p &lt; 0.01). % positive is the share of a sample's events in excess of the control;
              small values come from noise, so read it when the sample differs.
            </Typography>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button disabled={!rows?.length} onClick={exportCsv}>Export CSV</Button>
        <Button variant="contained" onClick={props.onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

function HistogramSubtraction(props: { sub: Subtraction; label: string; channelLabel: string }) {
  const theme = useTheme();
  const { edges, control, sample } = props.sub;
  const maxVal = Math.max(1e-9, ...control, ...sample);
  const xMin = edges[0]!, xMax = edges[edges.length - 1]!;
  const yMin = 10, yMax = 150, xLeft = 40, xRight = 550;

  const mapX = (v: number) => xLeft + ((v - xMin) / (xMax - xMin)) * (xRight - xLeft);
  const mapY = (v: number) => yMax - (v / maxVal) * (yMax - yMin);

  const rects = [];
  for (let i = 0; i < sample.length; i++) {
    if (sample[i]! > control[i]!) {
      rects.push(
        <rect
          key={i}
          x={mapX(edges[i]!)}
          y={mapY(sample[i]!)}
          width={mapX(edges[i + 1]!) - mapX(edges[i]!)}
          height={mapY(control[i]!) - mapY(sample[i]!)}
          fill={theme.palette.primary.main}
          fillOpacity={0.35}
        />
      );
    }
  }

  const stepPath = (arr: Float64Array) => {
    let d = "";
    for (let i = 0; i < arr.length; i++) {
      const x1 = mapX(edges[i]!);
      const x2 = mapX(edges[i + 1]!);
      const y = mapY(arr[i]!);
      if (i === 0) d += `M ${x1} ${y}`;
      else d += ` L ${x1} ${y}`;
      d += ` L ${x2} ${y}`;
    }
    return d;
  };

  return (
    <svg viewBox="0 0 560 180" width="100%" role="img" aria-label={props.label}>
      <line x1={xLeft} y1={yMax} x2={xRight} y2={yMax} stroke={theme.palette.divider} />
      {rects}
      <path d={stepPath(control)} fill="none" stroke={theme.palette.text.secondary} strokeWidth={1.5} />
      <path d={stepPath(sample)} fill="none" stroke={theme.palette.primary.main} strokeWidth={1.5} />
      <text x={xLeft} y={166} fontSize={11} fill={theme.palette.text.secondary} fontFamily={MONO}>{num(edges[0]!)}</text>
      <text x={xRight} y={166} fontSize={11} fill={theme.palette.text.secondary} fontFamily={MONO} textAnchor="end">{num(edges[edges.length - 1]!)}</text>
      <text x={295} y={176} fontSize={11} fill={theme.palette.text.secondary} fontFamily={MONO} textAnchor="middle">{props.channelLabel}</text>
    </svg>
  );
}
