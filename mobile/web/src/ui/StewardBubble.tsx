import { useEffect, useMemo, useState } from "react";
import { usePoll } from "../hooks.ts";
import { consoleHash, globalConsoleHash, go, terminalHash } from "../router.ts";
import { rexPane } from "../logic.ts";
import { deskGlance, deskSummary } from "../stewardLogic.ts";
import type { GateItem, Pane, Route } from "../types.ts";
import { StewardIcon } from "./icons.tsx";
import { StewardDesk } from "./StewardDesk.tsx";
import { useBubbleDrag } from "./useBubbleDrag.ts";
import "./steward.css";

const TAB_SCREENS: readonly string[] = ["panes", "sessions", "tasks", "stats"];
const PANE_SCREENS: readonly string[] = ["pane", "terminal", "git", "explorer", "console"];

/**
 * The steward as a bubble over every screen. The desk stays mounted while the sheet is shut: it speaks and reports when
 * a pane starts waiting, which must not depend on the sheet being open. On a pane's own screens the sheet's Console and
 * Terminal buttons open that pane's; elsewhere Console is the global one.
 */
export function StewardBubble({ panes, route }: { panes: Pane[]; route: Route }) {
  const [open, setOpen] = useState(false);
  const gatesPoll = usePoll<{ gates: GateItem[] }>("/api/gates", 5_000);
  const openGates = useMemo(
    () => (gatesPoll.data?.gates ?? []).filter((g) => g.status === "open"),
    [gatesPoll.data],
  );
  const desk = useMemo(() => deskGlance(panes), [panes]);
  const need = desk.waiting.length + openGates.length;
  const count = need || desk.working;
  const tabs = TAB_SCREENS.includes(route.name);
  const drag = useBubbleDrag(tabs ? "steward-bubble-tab" : "steward-bubble-deep", tabs ? "r" : "l");
  // A pane's Latest and Top chips sit in the bottom-right corner; with the bubble dragged there they step aside, at any height.
  const clearRight = !tabs && drag.side === "r";
  useEffect(() => {
    document.documentElement.toggleAttribute("data-bubble-right", clearRight);
    return () => document.documentElement.removeAttribute("data-bubble-right");
  }, [clearRight]);
  const paneId = PANE_SCREENS.includes(route.name) && "id" in route ? route.id : null;
  const screen = `${route.name}/${"id" in route ? route.id : ""}`;
  // Going anywhere (a pane opened from a report, a Console button) leaves the sheet behind.
  useEffect(() => setOpen(false), [screen]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const to = (hash: string) => {
    setOpen(false);
    go(hash);
  };
  const label = openGates.length > 0
    ? `${openGates.length} pending approval${openGates.length === 1 ? "" : "s"} \u00b7 ${deskSummary(desk)}`
    : deskSummary(desk);

  return (
    <>
      <button
        className="steward-bubble"
        data-track="Steward bubble"
        data-mode={tabs ? "tab" : "deep"}
        aria-label={`Steward: ${label}`}
        aria-expanded={open}
        style={drag.style}
        {...drag.handlers}
        onClick={() => !drag.dragged() && setOpen(true)}
      >
        <StewardIcon />
        {count > 0 && <span className="steward-badge" data-kind={need ? "need" : "work"} aria-hidden="true">{count}</span>}
      </button>
      <div className="steward-sheet" hidden={!open} role="dialog" aria-modal="true" aria-label="Steward">
        <div className="steward-scrim" onClick={() => setOpen(false)} />
        <div className="steward-panel">
          <header className="steward-sheet-head">
            <h2>Steward</h2>
            <button className="chip-btn" data-track="Steward console" onClick={() => to(paneId ? consoleHash(paneId) : globalConsoleHash)}>Console</button>
            {/* a rex block has no tmux session, so the browser terminal refuses it */}
            {paneId && !rexPane(paneId) && <button className="chip-btn" data-track="Steward terminal" onClick={() => to(terminalHash(paneId))}>Terminal</button>}
            <button className="icon-btn" aria-label="Close the steward" onClick={() => setOpen(false)}>{"\u00d7"}</button>
          </header>
          <div className="steward-sheet-body">
            <StewardDesk panes={panes} gates={openGates} onGateAnswered={gatesPoll.reload} />
          </div>
        </div>
      </div>
    </>
  );
}
