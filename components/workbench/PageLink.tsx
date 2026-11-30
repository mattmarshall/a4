"use client";

/**
 * A link to another of A4's pages. In the workbench it's followed in the
 * page; with `fullLoad` (the Letters demo), it's a plain link, which loads
 * the page afresh and is never prefetched, so the demo's workspace and the
 * tab's never share a page and nothing is fetched before it's chosen.
 */

import Link from "next/link";
import type { ReactNode } from "react";

export function PageLink({
  fullLoad,
  href,
  className,
  role,
  children,
  "aria-label": ariaLabel,
}: {
  fullLoad: boolean;
  href: string;
  className: string;
  role?: "menuitem";
  "aria-label"?: string;
  children: ReactNode;
}) {
  const props = { href, className, role, "aria-label": ariaLabel };
  return fullLoad ? <a {...props}>{children}</a> : <Link {...props}>{children}</Link>;
}
