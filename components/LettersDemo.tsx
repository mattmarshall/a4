"use client";

/**
 * The Letters demo's page (README, "Letters demo"): the workbench on the
 * demo's own workspace, held in memory. It renders only once that workspace
 * exists, so nothing reads a setting before the demo's memory holds them,
 * and mounts afresh on Start over.
 */

import { useEffect, useSyncExternalStore } from "react";
import { DEMO_COPY } from "./demo-copy";
import { Workbench } from "./Workbench";
import { currentDemo, holdDemo, releaseDemo, subscribeDemo } from "./workspace/demo-workspace";

export function LettersDemo() {
  useEffect(() => {
    holdDemo();
    return releaseDemo;
  }, []);
  const session = useSyncExternalStore(subscribeDemo, currentDemo, () => null);
  if (!session) {
    return (
      <main className="demo-opening" aria-busy="true">
        <p>{DEMO_COPY.opening}</p>
      </main>
    );
  }
  return <Workbench key={session.id} demo={session} />;
}
