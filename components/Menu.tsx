"use client";

/**
 * A small menu: a button that opens a popover list, closing on a choice, a
 * click outside, or Esc. Items are menuitem, menuitemradio, or
 * menuitemcheckbox buttons. `RowMenu` is the ⋮ menu on a list's rows.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

function useOutsideClose(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      // Handled: the Workbench's Esc (pose panel, focus mode) waits for the next press.
      e.preventDefault();
      close();
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export function Menu({
  label,
  title,
  align = "right",
  className,
  children,
}: {
  label: ReactNode;
  title?: string;
  align?: "left" | "right";
  className?: string;
  /** Items; `close` dismisses the menu (items close it automatically). */
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutsideClose(open, close);
  return (
    <div className={`menu ${className ?? ""}`} ref={ref}>
      <button
        type="button"
        className="btn btn-outline"
        aria-haspopup="menu"
        aria-expanded={open}
        title={title}
        onClick={() => setOpen((o) => !o)}
      >
        {label} ▾
      </button>
      {open ? (
        <div className="menu-list" data-align={align} role="menu">
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

/** Space between a row's ⋮ button and its list, and between the list and the window's edge, in CSS px. */
const ROW_MENU_GAP = 4;
const ROW_MENU_MARGIN = 8;

/**
 * A row's ⋮ menu. Its list floats over the page (fixed, under the button's
 * right edge, or above it when there's no room below), so a scrolling panel
 * doesn't clip it; scrolling or resizing closes it.
 */
export function RowMenu({
  label,
  className,
  children,
}: {
  /** The button's accessible name, such as "Actions for “Brief”". */
  label: string;
  className?: string;
  /** Items; `close` dismisses the menu (items close it automatically). */
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useOutsideClose(open, close);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // Placed before paint, so it never shows in the wrong place.
  useLayoutEffect(() => {
    const at = button.current?.getBoundingClientRect();
    const el = list.current;
    if (!open || !at || !el) return;
    const below = window.innerHeight - at.bottom;
    const up = below < el.offsetHeight + ROW_MENU_GAP + ROW_MENU_MARGIN && at.top > below;
    el.style.right = `${Math.max(ROW_MENU_MARGIN, window.innerWidth - at.right)}px`;
    el.style.top = up ? "auto" : `${at.bottom + ROW_MENU_GAP}px`;
    el.style.bottom = up ? `${window.innerHeight - at.top + ROW_MENU_GAP}px` : "auto";
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onScroll(e: Event) {
      if (!list.current?.contains(e.target as Node)) close();
    }
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  return (
    <div className="menu" ref={ref}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title="More actions"
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <circle cx="8" cy="3.5" r="1.3" />
          <circle cx="8" cy="8" r="1.3" />
          <circle cx="8" cy="12.5" r="1.3" />
        </svg>
      </button>
      {open ? (
        <div ref={list} className="menu-list" data-row="" role="menu" aria-label={label}>
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

const ITEM_ROLE = { item: "menuitem", radio: "menuitemradio", checkbox: "menuitemcheckbox" } as const;

export function MenuItem({
  onSelect,
  close,
  checked,
  kind = "item",
  disabled,
  danger,
  title,
  children,
}: {
  onSelect: () => void;
  close: () => void;
  /** For radio and checkbox items. */
  checked?: boolean;
  kind?: "item" | "radio" | "checkbox";
  disabled?: boolean;
  /** Deletes something: shown in the critical color. */
  danger?: boolean;
  title?: string | undefined;
  children: ReactNode;
}) {
  const role = ITEM_ROLE[kind];
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: aria-checked is set only when role is menuitemradio or menuitemcheckbox.
    <button
      type="button"
      role={role}
      className="menu-item"
      data-danger={danger ? "" : undefined}
      aria-checked={kind === "item" ? undefined : Boolean(checked)}
      disabled={disabled}
      title={title}
      onClick={() => {
        onSelect();
        close();
      }}
    >
      {children}
    </button>
  );
}
