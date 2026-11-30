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
import { useState } from "react";
import { SIGNIFICANT, type BinningResult } from "../core/binning";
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
  onExportCsv: (header: string[], rows: (string | number)[][]) => void;
  onClose: () => void;
}) {
  const [control, setControl] = useState(props.samples[0] ?? "");
  const [population, setPopulation] = useState("all");
  const [channels, setChannels] = useState<string[]>(props.channels[0] ? [props.channels[0].name] : []);
  const [rows, setRows] = useState<Row[] | null>(null);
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

  return (
    <Dialog open maxWidth="md" fullWidth onClose={props.onClose}>
      <DialogTitle>Compare to control</DialogTitle>
      <DialogContent>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", pt: 1, mb: 2 }}>
          <TextField select size="small" label="Control" value={control} sx={{ minWidth: 180 }}
            onChange={(e) => { setControl(e.target.value); setRows(null); }}>
            {props.samples.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Population" value={population} sx={{ minWidth: 180 }}
            onChange={(e) => { setPopulation(e.target.value); setRows(null); }}>
            {props.populations.map((p) => <MenuItem key={p.id} value={p.id}>{p.path}</MenuItem>)}
          </TextField>
          <Autocomplete
            multiple
            size="small"
            options={props.channels}
            getOptionLabel={(c) => c.label}
            isOptionEqualToValue={(a, b) => a.name === b.name}
            value={props.channels.filter((c) => channels.includes(c.name))}
            onChange={(_, v) => { setChannels(v.map((c) => c.name).slice(-2)); setRows(null); }}
            renderInput={(params) => <TextField {...params} label="Channels (up to 2)" />}
            sx={{ minWidth: 260, flex: 1 }}
          />
          <Button variant="contained" disabled={!channels.length || !control}
            onClick={() => setRows(props.compute(control, population, channels))}>
            Compare
          </Button>
        </Stack>
        {rows === null ? (
          <Typography variant="body2">Choose a control, a population and one or two channels, then compare.</Typography>
        ) : (
          <>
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
                    <TableRow key={name}>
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
