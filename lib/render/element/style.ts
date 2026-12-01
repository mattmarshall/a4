/**
 * The element's shadow-root CSS. Its paper, ink, selection, and placeholder
 * colors come from the shared palette, the same tokens the painter uses.
 */

import { PALETTE } from "../palette.ts";

export const DEFAULT_FONT = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace';

/**
 * A sheet lying on a desk, lit from the upper left as the 3D light is: a tight
 * contact shadow at its edge, and a softer one falling down and to the right.
 */
const PAPER_SHADOW = [
  "0 0 0 0.5px rgb(0 0 0 / 0.05)",
  "0.5px 1px 1px rgb(0 0 0 / 0.12)",
  "1px 2px 4px -1px rgb(0 0 0 / 0.12)",
  "3px 9px 16px -6px rgb(0 0 0 / 0.16)",
  "6px 22px 44px -16px rgb(0 0 0 / 0.24)",
].join(", ");

/**
 * The paper's tooth, tiled over the flat sheet as faint shading: an SVG noise
 * pattern, so no image loads.
 */
const GRAIN_SVG = [
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'>",
  "<filter id='t'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/>",
  "<feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.08 0 0 0 -0.02'/></filter>",
  "<rect width='100%' height='100%' filter='url(#t)'/></svg>",
].join("");

const PAPER_GRAIN = `url("data:image/svg+xml,${encodeURIComponent(GRAIN_SVG)}")`;

/** The palette's brass at `alpha`, for the flat strip's rule. */
function brass(alpha: number): string {
  const n = Number.parseInt(PALETTE.deco.brass.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

export const SHEET_STYLE = /* css */ `
:host {
  display: block;
  position: relative;
  --_font: var(--a4-font, ${DEFAULT_FONT});
}
:host([hidden]) { display: none; }
.stage { position: relative; overflow: hidden; }
.stage[data-render="3d"] { height: var(--a4-3d-height, 70vh); min-height: 260px; }
.gpu {
  display: none;
  width: 100%;
  height: 100%;
  border-radius: var(--a4-radius, 12px);
  touch-action: none;
}
.stage[data-render="3d"] .gpu { display: block; }
.flat { position: relative; margin: 0 auto; }
.stage[data-render="3d"] .flat {
  position: absolute;
  left: 0;
  top: 0;
  opacity: 0;
  pointer-events: none;
}
.stage[data-render="3d"] .page,
.stage[data-render="3d"] .paper,
.stage[data-render="3d"] .grain { display: none; }
.paper {
  position: absolute;
  left: 0;
  top: 0;
  background: ${PALETTE.paper};
  box-shadow: var(--a4-shadow, ${PAPER_SHADOW});
}
.grain {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
  background-image: ${PAPER_GRAIN};
  background-size: 180px 180px;
}
.page { position: absolute; left: 0; top: 0; display: block; }
.input {
  position: absolute;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  resize: none;
  overflow: hidden;
  outline: none;
  appearance: none;
  background: transparent;
  color: transparent;
  caret-color: ${PALETTE.ink};
  font-family: var(--_font);
  font-weight: 400;
  letter-spacing: 0;
  word-spacing: 0;
  font-kerning: none;
  font-variant-ligatures: none;
  font-feature-settings: "liga" 0, "calt" 0;
  white-space: break-spaces;
  word-break: break-all;
  overflow-wrap: anywhere;
  line-break: anywhere;
  tab-size: 2;
  text-align: left;
}
.input::selection { background: ${PALETTE.selection}; color: transparent; }
.input::placeholder { color: ${PALETTE.faint}; }
.focus { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.stage[data-render="3d"] .focus { display: none; }
.focus-faces { position: absolute; left: 0; top: 0; }
.focus-strip {
  position: absolute;
  pointer-events: auto;
  cursor: text;
  box-shadow: 0 0 0 0.75px ${brass(0.85)};
}
.print { display: none; }
@media print {
  /* One true-size page per sheet, on the named page of its paper (globals.css declares them). */
  :host {
    display: block !important;
    width: 210mm !important;
    height: 297mm !important;
    page: a4;
    overflow: hidden;
    break-before: page;
    break-after: page;
    break-inside: avoid;
  }
  :host([size="a5"]) { width: 148mm !important; height: 210mm !important; page: a5; }
  :host([size="a6"]) { width: 105mm !important; height: 148mm !important; page: a6; }
  .stage { height: 297mm !important; }
  :host([size="a5"]) .stage { height: 210mm !important; }
  :host([size="a6"]) .stage { height: 148mm !important; }
  .gpu, .flat, .focus { display: none !important; }
  .print {
    display: block;
    position: absolute;
    inset: 0;
    background: #fff;
    color: #000;
    font-family: var(--_font);
  }
  .print div { position: absolute; white-space: pre; }
}
`;
