"use client";

/**
 * The desk: the open sheets (with captions and slot pickers in Compare), the
 * desk tools, and the pose panel. Pose and camera (fold, curl, tilt, turn,
 * light) are state of this component alone, so orbiting or folding a sheet
 * re-renders only the stage, never the library or the inspector.
 */

import { useState, type CSSProperties, type ReactNode, type RefCallback, type RefObject } from "react";
import type { Analysis } from "@/lib/analysis";
import {
  type A4Bounds,
  type A4Focus,
  type A4MarkDetail,
  type A4Plane,
  type LensAttr,
  FLAT,
  type Pose,
} from "@/lib/render";
import type { PageSpec } from "@/lib/page";
import { decodeRef, encodeRef, libraryRef, type PageRef, type PageSummary } from "@/lib/persist";
import type { FolderSnapshot, Slot } from "@/lib/workspace";
import type { StageSlot } from "./stage";
import { A4Sheet, type A4SheetHandle } from "../A4Sheet";
import { VERDICT_LABEL } from "../analysis-copy";
import { DEFAULT_VIEW, SheetControls, type SheetView } from "../SheetControls";
import { SaveStatusPill } from "./SaveStatusPill";
import type { SheetMargin } from "./useMarginMarks";

type Render = "3d" | "flat";

function SlotPicker({
  slot,
  current,
  pages,
  folder,
  onOpen,
}: {
  slot: Slot;
  current: PageRef | null;
  pages: readonly PageSummary[];
  folder: FolderSnapshot;
  onOpen: (slot: Slot, ref: PageRef) => void;
}) {
  const files = folder.state.status === "connected" ? folder.files.filter((f) => !f.unreadable) : [];
  return (
    <select
      className="select slot-select"
      aria-label={`Page in slot ${slot.toUpperCase()}`}
      value={encodeRef(current)}
      onChange={(e) => {
        const ref = decodeRef(e.target.value);
        if (ref) onOpen(slot, ref);
      }}
    >
      <optgroup label="Library">
        {pages.map((p) => (
          <option key={p.name} value={encodeRef(libraryRef(p.name))}>
            {p.name}
          </option>
        ))}
      </optgroup>
      {files.length ? (
        <optgroup label={folder.state.status === "connected" ? folder.state.name : "Folder"}>
          {files.map((f) => (
            <option key={f.path} value={encodeRef({ kind: "file", path: f.path })}>
              {f.path}
            </option>
          ))}
        </optgroup>
      ) : null}
    </select>
  );
}

/** What the letter view puts on the stage (letter-view spec). */
interface LetterViewStage {
  /** Each shown sheet's caption, in place of the Compare caption. */
  captions: Readonly<Partial<Record<Slot, ReactNode>>>;
  /** The line under the opened letter, in place of the desk tools. */
  line: ReactNode;
  /** The sheet the line sits under. */
  lineSlot: Slot;
}

/** The letter view's camera: the sheets flat and facing the reader. */
const FACING = { tilt: 0, turn: 0 } as const;

export interface SheetStageProps {
  /** Handles to the sheets, for focus, selection, and the fold. */
  handles: Readonly<Record<Slot, RefObject<A4SheetHandle | null>>>;
  slots: Readonly<Record<Slot, StageSlot>>;
  analyses: Readonly<Record<Slot, Analysis>>;
  compare: boolean;
  /** The slot the pose panel and the desk tools act on. */
  target: Slot;
  /** Storage is open: sheets show once their page is. */
  ready: boolean;
  failure: string | null;
  /** Each slot's page spec: the preset on its page's size. */
  specs: Readonly<Record<Slot, PageSpec>>;
  lens: LensAttr;
  planes: Readonly<Record<Slot, Readonly<Record<string, A4Plane>> | undefined>>;
  render: Render;
  /** CSS px per mm, or null to let the 3D stage fit. */
  zoom: number | null;
  grid: boolean;
  /** What the slot pickers list. */
  pages: readonly PageSummary[];
  folder: FolderSnapshot;
  deskRef: RefCallback<HTMLDivElement>;
  stageHeight: number;
  focus: boolean;
  posePanel: boolean;
  onPosePanel: (open: boolean) => void;
  onOpen: (slot: Slot, ref: PageRef) => void;
  onEdit: (slot: Slot, text: string) => void;
  onActivate: (slot: Slot) => void;
  onRender: (render: Render) => void;
  /** The margin's controls (MarginReel) at the desk's bottom left, given the lamp's azimuth. */
  deskLead?: ((light: number) => ReactNode) | null;
  /** Desk actions for the active page, shown in both renderings (Seal…, or a sealed letter's chip). */
  deskActions?: ReactNode;
  /** Shown over the desk (the lens legend, the focus bar). */
  children?: ReactNode;
  /** Shown above the sheets, in the desk's flow (a share link's banner, the demo's note, the letter view's bar). */
  notice?: ReactNode;
  /** Each sheet's margin: its marks, lens and lens row, planes, and highlights (in place of `lens` and `planes`). */
  margins?: Readonly<Record<Slot, SheetMargin>> | undefined;
  /** shown, muted, or hidden. */
  marksMode?: "shown" | "muted" | "hidden" | undefined;
  /** The pointer reached a sheet's mark, or left its marks. */
  onMark?: (slot: Slot, detail: A4MarkDetail) => void;
  /** Each sheet's rows lifted into focus (line-focus spec). */
  foci?: Readonly<Record<Slot, { readonly text: string; readonly foci: readonly A4Focus[] } | null>>;
  /** The primary strip on sheet `slot` settled, moved, or went (null). */
  onStrip?: (slot: Slot, bounds: A4Bounds | null) => void;
  /**
   * The letter view: word captions, the line under the opened letter, and
   * the camera facing the reader. The stage's own camera isn't changed, so
   * the workbench shows it as it was; Fold, Pose…, and the pose panel hide.
   */
  letterView?: LetterViewStage | null;
}

export function SheetStage(props: SheetStageProps) {
  const { handles, slots, analyses, compare, target, specs, render, focus, posePanel, onPosePanel } = props;
  const [poses, setPoses] = useState<Record<Slot, Pose>>({ a: FLAT, b: FLAT });
  const [view, setView] = useState<SheetView>(DEFAULT_VIEW);
  const shown: readonly Slot[] = compare ? ["a", "b"] : ["a"];
  const fold = () => handles[target].current?.fold();
  const letterView = props.letterView ?? null;
  // Dragging in the letter view turns the camera for the moment, but isn't kept for the workbench.
  const camera = letterView ? FACING : view;
  const quiet = focus || letterView !== null;
  const sheetsStyle = { "--a4-3d-height": `${props.stageHeight}px` } as CSSProperties;

  return (
    <main className="desk-frame" data-print="flow" data-margin-controls={props.deskLead && !quiet ? "" : undefined}>
      <div className="desk" ref={props.deskRef} data-print="flow">
        {props.failure ? (
          <div className="banner" role="alert" data-print="hide">
            Couldn’t open page storage: {props.failure}
          </div>
        ) : null}
        {props.notice}
        <div className={`sheets render-${render}`} style={sheetsStyle} data-print="flow">
          {shown.map((slot) => {
            const state = slots[slot];
            const analysis = analyses[slot];
            const spec = specs[slot];
            const size = spec.paper.toUpperCase();
            return (
              <div
                key={slot}
                className="sheet-col"
                data-active={compare && target === slot && !letterView ? "" : undefined}
                data-print="flow"
              >
                {letterView ? (
                  <div className="sheet-caption letter-caption-row" data-print="hide">
                    {letterView.captions[slot] ?? null}
                  </div>
                ) : null}
                {!letterView && compare ? (
                  <div className="sheet-caption" data-print="hide">
                    <b>{slot.toUpperCase()}</b>
                    {state.kind === "shared" ? (
                      // A shared page: it isn't one of the reader's, so there's nothing to pick.
                      <span className="slot-shared-name">{state.label}</span>
                    ) : (
                      <SlotPicker
                        slot={slot}
                        current={state.ref}
                        pages={props.pages}
                        folder={props.folder}
                        onOpen={props.onOpen}
                      />
                    )}
                    <SaveStatusPill status={state.status} />
                    <span>
                      {spec.paper === "a4" ? null : `${size} · ${spec.cols}×${spec.rows} · `}
                      {VERDICT_LABEL[analysis.assessment.verdict]} · ≈{analysis.metrics.tokens.toLocaleString("en-US")}{" "}
                      tokens
                    </span>
                  </div>
                ) : null}
                <A4Sheet
                  ref={handles[slot]}
                  // An empty slot hides its sheet; a shared page shows.
                  className={!props.ready || state.kind === "empty" ? "sheet-hidden" : undefined}
                  value={state.text}
                  onValue={(text) => props.onEdit(slot, text)}
                  onFocus={() => props.onActivate(slot)}
                  onRender={props.onRender}
                  onViewChange={({ tilt, turn }) => {
                    if (!letterView) setView((v) => ({ ...v, tilt, turn }));
                  }}
                  onPoseChange={(pose) => setPoses((p) => ({ ...p, [slot]: pose }))}
                  preset={spec.id}
                  size={spec.paper}
                  lens={props.margins?.[slot].lens ?? props.lens}
                  planes={props.margins ? props.margins[slot].planes : props.planes[slot]}
                  lensRow={props.margins?.[slot].lensRow}
                  marks={props.margins?.[slot].marks}
                  marksMode={props.marksMode}
                  highlights={props.margins?.[slot].highlights}
                  onMark={(detail) => props.onMark?.(slot, detail)}
                  foci={props.foci?.[slot] ?? null}
                  onStrip={(bounds) => props.onStrip?.(slot, bounds)}
                  render={render}
                  pose={poses[slot]}
                  tilt={camera.tilt}
                  turn={camera.turn}
                  light={view.light}
                  zoom={props.zoom}
                  grid={props.grid}
                  readOnly={state.readOnly}
                  label={`${state.label ?? `Page ${slot.toUpperCase()}`}: ${size} page, ${spec.cols} columns by ${spec.rows} rows`}
                />
                {letterView && letterView.lineSlot === slot ? letterView.line : null}
              </div>
            );
          })}
        </div>
      </div>

      {props.deskLead && !quiet ? <div className="margin-controls">{props.deskLead(view.light)}</div> : null}
      {(render === "3d" || props.deskActions) && !quiet ? (
        <div className="desk-tools" data-print="hide">
          {props.deskActions}
          {render === "3d" ? (
            <>
              <button type="button" className="btn btn-outline" onClick={fold} title="Play the letter fold">
                ▶ Fold
              </button>
              <button
                type="button"
                className="btn btn-outline"
                aria-pressed={posePanel}
                aria-expanded={posePanel}
                onClick={() => onPosePanel(!posePanel)}
                title="Fold, curl, tilt, turn, and light"
              >
                Pose…
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {posePanel && render === "3d" && !quiet ? (
        <div className="pose-panel" role="dialog" aria-label="Pose and camera" data-print="hide">
          <button
            type="button"
            className="btn pose-close"
            onClick={() => onPosePanel(false)}
            aria-label="Close pose and camera"
          >
            ×
          </button>
          <SheetControls
            active={target}
            compare={compare}
            pose={poses[target]}
            onPose={(pose) => setPoses((p) => ({ ...p, [target]: pose }))}
            view={view}
            onView={setView}
            onFold={fold}
            onReset={() => {
              setPoses({ a: FLAT, b: FLAT });
              setView(DEFAULT_VIEW);
            }}
          />
        </div>
      ) : null}

      {props.children}
    </main>
  );
}
