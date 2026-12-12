import { useState } from "react";
import { go } from "../router.ts";
import { BackIcon } from "../ui/icons.tsx";

/** The PC's own peripherals page — screen glance, volume, brightness, display off, mic and camera clips — served by the pcnode sidecar and embedded whole. */
export function PcNode() {
  // Remounting the iframe is the reload: the panel re-reads its state and takes a fresh screen shot.
  const [attempt, setAttempt] = useState(0);
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" data-track="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>This PC<small>screen, sound, display</small></h1>
        <button data-track="Reload the PC panel" onClick={() => setAttempt((n) => n + 1)}>Reload</button>
      </header>
      <div className="terminal-wrap">
        <iframe key={attempt} className="pc-frame" src="/pcnode/" title="PC peripherals panel" />
      </div>
    </div>
  );
}
