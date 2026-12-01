"use client";

/**
 * The Workbench's keyboard shortcuts, on one window listener:
 *
 * - Cmd/Ctrl+S saves now instead of opening the browser's save dialog.
 * - F toggles focus mode when nothing editable has focus.
 * - Ctrl+. brings the caret's line into focus, or leaves it (line-focus
 *   spec). While a line is in focus, Alt+N and Alt+P step through lines,
 *   Alt+G then N or P through findings, Alt+H widens to the block, and
 *   Ctrl+G leaves. The Alt keys pass through when nothing is in focus, so
 *   they type as usual (ñ, ©).
 * - Esc closes the innermost thing open. Menus, dialogs, and fields handle
 *   their own Esc first and mark it handled (`preventDefault`); otherwise Esc
 *   goes to `escape` (the line focus, the page card, the pose panel, then
 *   focus mode).
 */

import { useEffect, useRef } from "react";
import { type FocusAction, focusKey } from "./line-focus";

/** How long Alt+G waits for N or P, in ms. */
const PREFIX_MS = 1000;

export interface Shortcuts {
  save(): void;
  toggleFocus(): void;
  escape(): void;
  /** The line focus: whether a line is in focus, Ctrl+., and the keys that act while one is. */
  lineFocus?: {
    readonly focused: boolean;
    toggle(): void;
    act(action: Exclude<FocusAction, "toggle" | "prefix" | "cancel">): void;
  };
}

/** True when typing goes into a field or a sheet. */
function editable(el: Element | null): boolean {
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    tag === "A4-SHEET" ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

/** True when an open dialog has the event: it handles its own Esc. */
function inDialog(e: KeyboardEvent): boolean {
  return e.target instanceof Element && e.target.closest("dialog[open]") !== null;
}

export function useShortcuts(shortcuts: Shortcuts): void {
  // The listener is attached once and reads the latest handlers.
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    // Alt+G was pressed: the next key may be N or P.
    let prefix = false;
    let prefixTimer: ReturnType<typeof setTimeout> | undefined;
    const endPrefix = () => {
      prefix = false;
      clearTimeout(prefixTimer);
    };
    function onKey(e: KeyboardEvent) {
      const handlers = latest.current;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handlers.save();
        return;
      }
      const lineFocus = handlers.lineFocus;
      const action = lineFocus ? focusKey(e, { focused: lineFocus.focused, prefix }) : null;
      if (lineFocus && action) {
        if (action === "cancel") {
          endPrefix();
        } else if (action === "prefix") {
          e.preventDefault();
          endPrefix();
          prefix = true;
          prefixTimer = setTimeout(endPrefix, PREFIX_MS);
          return;
        } else if (action === "toggle") {
          e.preventDefault();
          endPrefix();
          lineFocus.toggle();
          return;
        } else if (!(action === "leave" && e.key === "Escape")) {
          // Esc goes the usual way below, so a menu or a dialog closes first.
          e.preventDefault();
          endPrefix();
          lineFocus.act(action);
          return;
        }
      }
      if (e.key === "Escape") {
        if (!e.defaultPrevented && !inDialog(e)) handlers.escape();
        return;
      }
      if (
        (e.key === "f" || e.key === "F") &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !editable(document.activeElement)
      ) {
        e.preventDefault();
        handlers.toggleFocus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      endPrefix();
    };
  }, []);
}
