/**
 * The density analysis: layout, metrics, signals, verdict, findings, the
 * lenses, and compressibility. Depends only on lib/page. Tools import the
 * report proto from ./report.ts directly, which keeps it out of the UI's
 * first load.
 */

export { analyze, pageLayout, type Analysis } from "./analyze.ts";
export type { Finding, Severity, VerdictId } from "./assess.ts";
export { classifyLines, type LineKind } from "./classify.ts";
export { compressibility } from "./compress.ts";
export { DEFAULT_CONFIG } from "./config.ts";
export { KIND_LABEL, LENSES, segmentsFor, type SegmentStyle } from "./lenses.ts";
export {
  type Marks,
  type MarkTone,
  marksFor,
  STACK_LENS,
} from "./marks.ts";
export {
  type PageReadout,
  type RowFinding,
  type RowReading,
  rowReadout,
  type SimilarPair,
} from "./readout.ts";
export type { Tone } from "./signals.ts";
export { isSyntaxAt } from "./syntax.ts";
export { lineMatches } from "./match.ts";
export { termRanges } from "./terms.ts";
