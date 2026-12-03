import { compensate, isSpillover, spilloverFor } from "../core/compensation";
import type { Spillover } from "../core/fcs";
import type { FcsFile } from "../core/fcs";
import type { Dimension, Gate } from "../core/gates";
import type { Population } from "../core/populations";
import { evaluateFormula, isDerivedParameter, parseFormula, type DerivedParameter } from "../core/formula";
import { mapColumn, type ChannelMap } from "../core/normalise";
import { arcsinh, hyperlog, linear, log, logicle, type TransformSpec } from "../core/transforms";

export type Tool = "none" | "rect" | "polygon" | "ellipse" | "quad" | "hinge" | "divider" | "range";
export const HIST = "__histogram__";
export const DEMO_NAME = "Demo sample (synthetic)";

export interface Sample {
  id: string;
  name: string;
  file: FcsFile;
  names: string[];
  compensated?: Float32Array[];
  compensatedWith?: string; // JSON of the matrix behind `compensated`
  derivedCols?: { base: Float32Array[]; key: string; all: Float32Array[] };
  norm?: { key: string; maps: Record<string, ChannelMap> }; // set each render from the workspace's normalisation
  normalisedCols?: { base: Float32Array[]; key: string; cols: Float32Array[] };
}

/** Batches are sample groups; each batch's reference is aligned to the anchor batch's reference. */
export interface Normalisation {
  channels: string[];
  anchor: string; // group name
  references: Record<string, string>; // group name to the file name of its reference sample
}

export interface Template {
  populations: Population[];
  scales: Record<string, TransformSpec>;
  spillover?: Spillover; // edited compensation matrix
  samples?: string[]; // file names open when a workspace was saved
  derived?: DerivedParameter[];
  groups?: Record<string, string>; // sample file name to group name
  keywordColumns?: string[]; // FCS keywords shown next to samples and in the statistics export
  annotations?: Annotations;
  overrides?: Record<string, Record<string, Gate>>; // sample file name to population id to that sample's own gate
  keywordEdits?: Record<string, Record<string, string>>; // sample file name to FCS keyword to the value that replaces or adds to the file's
  normalisation?: Normalisation; // reference samples per group, aligned by quantile mapping
  formulaColumns?: DerivedParameter[]; // sample table columns computed from other statistics
  views?: Record<string, PlotView>; // population id ("all" for every event) to the plot it was last shown with
}

/** The axes and plot type a population was last shown with. */
export interface PlotView {
  x: string;
  y: string;
  style: string;
}

/** Gating applied by itself when every newly opened file's name matches `pattern`. */
export interface TemplateRule {
  id: string;
  pattern: string;
  template: Template;
  statKeys: string[];
}

/** A named copy of the gating, to try another strategy and come back. */
export interface GatingVersion {
  id: string;
  name: string;
  saved: string; // ISO time
  template: Template;
}

export interface Annotations {
  columns: string[]; // user-defined columns, in order
  values: Record<string, Record<string, string>>; // sample file name to column to value
}

const isStrings = (v: unknown): v is Record<string, string> =>
  !!v && typeof v === "object" && Object.values(v).every((x) => typeof x === "string");

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isOverrides = (o: unknown): boolean =>
  isObject(o) && Object.values(o).every((gates) => isObject(gates) && Object.values(gates).every((g) => isObject(g) && typeof g.kind === "string"));

function isAnnotations(a: unknown): a is Annotations {
  return !!a && typeof a === "object" && Array.isArray((a as Annotations).columns) && (a as Annotations).columns.every((c) => typeof c === "string") &&
    !!(a as Annotations).values && typeof (a as Annotations).values === "object" && Object.values((a as Annotations).values).every(isStrings);
}

const isNormalisation = (n: unknown): boolean =>
  isObject(n) && Array.isArray(n.channels) && n.channels.every((c) => typeof c === "string") && typeof n.anchor === "string" && isStrings(n.references);

export function isTemplate(t: unknown): t is Template {
  return !!t && typeof t === "object" && Array.isArray((t as Template).populations) && typeof (t as Template).scales === "object" &&
    ((t as Template).spillover === undefined || isSpillover((t as Template).spillover)) &&
    ((t as Template).samples === undefined || (Array.isArray((t as Template).samples) && (t as Template).samples!.every((n) => typeof n === "string"))) &&
    ((t as Template).derived === undefined || (Array.isArray((t as Template).derived) && (t as Template).derived!.every(isDerivedParameter))) &&
    ((t as Template).groups === undefined || isStrings((t as Template).groups)) &&
    ((t as Template).keywordColumns === undefined || (Array.isArray((t as Template).keywordColumns) && (t as Template).keywordColumns!.every((k) => typeof k === "string"))) &&
    ((t as Template).annotations === undefined || isAnnotations((t as Template).annotations)) &&
    ((t as Template).overrides === undefined || isOverrides((t as Template).overrides)) &&
    ((t as Template).normalisation === undefined || isNormalisation((t as Template).normalisation)) &&
    ((t as Template).formulaColumns === undefined || (Array.isArray((t as Template).formulaColumns) && (t as Template).formulaColumns!.every(isDerivedParameter))) &&
    ((t as Template).keywordEdits === undefined || (isObject((t as Template).keywordEdits) && Object.values((t as Template).keywordEdits!).every(isStrings))) &&
    ((t as Template).views === undefined || (isObject((t as Template).views) && Object.values((t as Template).views!).every(isPlotView)));
}

const isPlotView = (v: unknown): v is PlotView =>
  isObject(v) && typeof v.x === "string" && typeof v.y === "string" && typeof v.style === "string";

/** Sets a sample's parameter names to its file's parameters followed by the derived ones. */
export function withDerived(s: Sample, derived: DerivedParameter[]): Sample {
  const names = [...s.file.parameters.map((p) => p.name), ...derived.map((d) => d.name)];
  if (names.join("\n") !== s.names.join("\n")) s.names = names; // keep the array stable for memo dependencies
  return s;
}

export function baseColumns(s: Sample, useCompensation: boolean, edited?: Spillover): Float32Array[] {
  const names = s.file.parameters.map((p) => p.name);
  const spill = spilloverFor(names, s.file.spillover, edited);
  if (!useCompensation || !spill) return s.file.data;
  const key = JSON.stringify(spill);
  if (s.compensatedWith !== key || !s.compensated) {
    s.compensated = compensate(names, s.file.data, spill);
    s.compensatedWith = key;
  }
  return s.compensated;
}

/** The columns with each mapped channel warped onto the anchor batch; cached until the inputs change. */
function normalised(s: Sample, base: Float32Array[]): Float32Array[] {
  if (!s.norm || !Object.keys(s.norm.maps).length) return base;
  if (s.normalisedCols?.base !== base || s.normalisedCols.key !== s.norm.key) {
    const names = s.file.parameters.map((p) => p.name);
    const maps = s.norm.maps;
    s.normalisedCols = { base, key: s.norm.key, cols: base.map((c, i) => (maps[names[i]!] ? mapColumn(c, maps[names[i]!]!) : c)) };
  }
  return s.normalisedCols.cols;
}

/** File (optionally compensated and normalised) columns, then one column per derived name in `s.names`. */
export function columns(s: Sample, useCompensation: boolean, edited?: Spillover, derived: DerivedParameter[] = []): Float32Array[] {
  const base = normalised(s, baseColumns(s, useCompensation, edited));
  const used = derived.filter((d) => s.names.includes(d.name));
  if (!used.length) return base;
  const key = JSON.stringify(used);
  if (s.derivedCols?.base !== base || s.derivedCols.key !== key) {
    const names = s.file.parameters.map((p) => p.name);
    const cols = [...base];
    for (const d of used) {
      // A sample without a formula's inputs gets an empty (NaN) column, so gates and plots still line up.
      let col: Float32Array;
      try {
        col = evaluateFormula(parseFormula(d.formula, names), names, cols);
      } catch {
        col = new Float32Array(s.file.eventCount).fill(NaN);
      }
      names.push(d.name);
      cols.push(col);
    }
    s.derivedCols = { base, key, all: cols };
  }
  return s.derivedCols.all;
}

/** Linear scale over the middle 99 % of a derived column's finite values, padded by 5 %; ratios have long tails. */
export function rangeScale(col: Float32Array): TransformSpec {
  const v = col.filter(Number.isFinite).sort();
  const at = (p: number) => v[Math.min(v.length - 1, Math.floor(p * v.length))]!;
  const [min, max] = v.length ? [at(0.005), at(0.995)] : [0, 1];
  if (!(max > min)) return { kind: "linear", min: min - 1, max: max + 1 };
  const pad = (max - min) * 0.05;
  return { kind: "linear", min: min - pad, max: max + pad };
}

export function defaultScale(s: Sample | undefined, name: string): TransformSpec {
  const p = s?.file.parameters.find((q) => q.name === name);
  const range = p?.range && p.range > 1 ? p.range : 262144;
  if (/^(FSC|SSC|Time)/i.test(name)) return { kind: "linear", min: 0, max: range };
  return { kind: "logicle", T: Math.max(range, 1024), W: 0.5, M: 4.5, A: 0 };
}

export function retarget(spec: TransformSpec, kind: TransformSpec["kind"]): TransformSpec {
  const top = spec.kind === "logicle" || spec.kind === "hyperlog" ? spec.T : spec.max;
  switch (kind) {
    case "linear": return linear(0, top).spec;
    case "log": return log(1, top).spec;
    case "arcsinh": return arcsinh(150, -1000, top).spec;
    case "logicle": return logicle(top, 0.5, 4.5, 0).spec;
    case "hyperlog": return hyperlog(top, 0.5, 4.5, 0).spec;
  }
}

export function paramLabel(s: Sample, name: string): string {
  const p = s.file.parameters.find((q) => q.name === name);
  return p?.label && p.label !== name ? `${name} (${p.label})` : name;
}

export const sameDim = (a: Dimension, b: Dimension | null) =>
  !!b && a.param === b.param && JSON.stringify(a.scale) === JSON.stringify(b.scale);

export function descendants(populations: Population[], id: string): Set<string> {
  const out = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of populations) {
      // Boolean populations go with any population they combine.
      const uses = (p.parentId !== null && out.has(p.parentId)) || (p.gate.kind === "boolean" && p.gate.of.some((id) => out.has(id)));
      if (uses && !out.has(p.id)) out.add(p.id), (grew = true);
    }
  }
  return out;
}

let nextId = Date.now();
export const newId = (prefix = "p") => `${prefix}${(nextId++).toString(36)}`;

export function download(name: string, text: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
