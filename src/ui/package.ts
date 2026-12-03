import type { Dimension, Gate } from "../core/gates";
import { count, pathOf, type Population } from "../core/populations";
import { fromSpec } from "../core/transforms";
import type { ZipEntry } from "../core/zip";
import { paramLabel, type Sample } from "./model";
import { drawAxes, drawContour, drawDensity, drawDots, drawGate, drawHistogram, frame, type PlotStyle } from "./plot";

const SIZE = 600;

/** A file or folder name that is valid on every system. */
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim() || "_";

type Drawn = Exclude<Gate, { kind: "boolean" | "clean" }>;
type Plot = { parentId: string | null; x: Dimension; y?: Dimension; children: { id: string; name: string; gate: Drawn }[] };

/** The gating strategy as plots: one per parent population and axis pair, with its children's gates. */
export function strategy(pops: Population[]): Plot[] {
  const plots = new Map<string, Plot>();
  for (const p of pops) {
    const g = p.gate;
    if (g.kind === "boolean" || g.kind === "clean") continue;
    const y = g.kind === "range" ? undefined : g.y;
    const key = JSON.stringify([p.parentId, g.x, y]);
    const plot = plots.get(key) ?? { parentId: p.parentId, x: g.x, y, children: [] };
    plot.children.push({ id: p.id, name: p.name, gate: g });
    plots.set(key, plot);
  }
  return [...plots.values()];
}

/** PNG images of a sample's gating strategy, in a folder named after the sample. */
export async function plotImages(s: Sample, cols: Float32Array[], pops: Population[], masks: Map<string, Uint8Array>, style: PlotStyle): Promise<ZipEntry[]> {
  const plots = strategy(pops);
  const out: ZipEntry[] = [];
  for (const plot of plots) {
    const xs = cols[s.names.indexOf(plot.x.param)];
    const ys = plot.y && cols[s.names.indexOf(plot.y.param)];
    if (!xs || (plot.y && !ys)) continue;
    const canvas = document.createElement("canvas");
    const f = frame(canvas, SIZE, true);
    const mask = plot.parentId ? masks.get(plot.parentId) : undefined;
    const xt = fromSpec(plot.x.scale);
    if (plot.y && ys) {
      const yt = fromSpec(plot.y.scale);
      if (style === "density") drawDensity(f, xs, ys, xt, yt, mask);
      else if (style === "dot") drawDots(f, xs, ys, xt, yt, mask);
      else drawContour(f, xs, ys, xt, yt, style, mask);
      drawAxes(f, xt, yt, paramLabel(s, plot.x.param), paramLabel(s, plot.y.param));
    } else {
      drawHistogram(f, xs, xt, mask);
      drawAxes(f, xt, null, paramLabel(s, plot.x.param), "Count");
    }
    const total = mask ? count(mask) : s.file.eventCount;
    for (const c of plot.children) {
      const m = masks.get(c.id);
      drawGate(f, c.gate, m && total ? `${c.name} ${((count(m) / total) * 100).toFixed(1)}%` : c.name);
    }
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) continue;
    const parent = plot.parentId ? pathOf(pops, plot.parentId) : "All events";
    // A parent gated on several axis pairs gets one image per pair.
    const several = plots.filter((p) => p.parentId === plot.parentId).length > 1;
    const axes = several ? ` - ${plot.x.param} vs ${plot.y?.param ?? "count"}` : "";
    out.push({ name: `${fileName(s.name)}/${fileName(parent + axes)}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
  }
  return out;
}
