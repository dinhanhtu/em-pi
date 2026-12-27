import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { canSpeak } from "../speech.ts";
import { announce, glanceParts, plainReport } from "../stewardLogic.ts";
import type { Pane, PaneAccount, Status } from "../types.ts";
import { useBarSlots } from "./barSlots.tsx";
import { StatusChip } from "./Chip.tsx";
import { ChevronIcon, SpeakerIcon } from "./icons.tsx";
import { statusHint } from "../statusHint.ts";
import { PaneAccount as AccountDetails } from "./PaneAccount.tsx";
import { AgentControls } from "./AgentControls.tsx";
import { PaneAccountActions } from "./PaneAccountActions.tsx";
import { PaneModel } from "./PaneModel.tsx";
import { PaneName } from "./PaneName.tsx";
import { StewardReport, StewardSwitches, StewardTalk, useSpeaker, useStewardPrefs } from "./StewardTalk.tsx";
import { useSteward } from "./useSteward.ts";

interface Props {
  paneId: string;
  name: string;
  status: Status;
  since: number | null;
  runStart?: number | null;
  git: Pane["git"];
  agent: string | null;
  /** The name the pane carries, empty when it has none: `name` above is what to call it either way. */
  given: string;
  onRename: (next: string) => Promise<unknown>;
  /** A Rex pane's agent can be closed but not started again. */
  closeOnly: boolean;
  onAct: (path: "new" | "resume" | "restart" | "close") => Promise<{ paneClosed?: boolean } | undefined>;
}

/**
 * The agent's state at a glance, kept above the transcript: status, model, context fill and git on one line (the hint and the
 * speaker show once it is open), with a report in plain
 * words that a cheap model writes on request (or when a run ends) and that can be read aloud. A typed or spoken question
 * is answered from the same facts. The steward only reports: it types nothing into the pane.
 */
export function Steward({ paneId, name, status, since, runStart, git, agent, given, onRename, closeOnly, onAct }: Props) {
  const account = usePoll<PaneAccount>(`/api/panes/${encodeURIComponent(paneId)}/account`, 20000);
  const { report, run } = useSteward(`/api/panes/${encodeURIComponent(paneId)}/steward`);
  const [open, setOpen] = useStoredFlag("steward-open", false);
  const prefs = useStewardPrefs();
  const { speaking, speak, toggle } = useSpeaker();
  const parts = glanceParts({ model: account.data?.context?.model ?? null, context: account.data?.context, compactions: account.data?.compactions, git });
  const hint = statusHint(status, since, runStart);
  const slots = useBarSlots();

  const ask = async (q: string) => {
    const text = await run(q, prefs.model.trim(), prefs.focus.trim());
    if (text && prefs.voice) speak(text);
    return text;
  };
  // A run that ends is worth a word: a model report when asked for, else the plain line (voice only).
  const before = useRef<Status | null>(null);
  const latest = useRef({ ask, speak, prefs, name });
  latest.current = { ask, speak, prefs, name };
  useEffect(() => {
    const line = announce(before.current, status, latest.current.name);
    before.current = status;
    if (!line) return;
    if (latest.current.prefs.auto) void latest.current.ask("");
    else if (latest.current.prefs.voice) latest.current.speak(line);
  }, [status]);

  const readAloud = report.state === "done" && report.text ? report.text : plainReport(name, status, parts);
  const speaker = open && canSpeak() && (
    <button className="icon-btn steward-icon" aria-label={speaking ? "Stop reading" : "Read the report aloud"} aria-pressed={speaking} data-track="Steward speak" onClick={() => toggle(readAloud)}><SpeakerIcon stop={speaking} /></button>
  );
  const line = <span className="steward-line">{parts.map((p, i) => <span key={p.text}>{i > 0 && " \u00b7 "}<span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span></span>)}</span>;
  const more = (
    <>
      {open && <AccountDetails paneId={paneId} inline />}
      {open && (
        <div className="steward-actions">
          {(agent === "omp" || agent === "claude") && <PaneModel paneId={paneId} />}
          <PaneAccountActions paneId={paneId} />
          {agent && <StewardSwitches />}
          <PaneName name={given} onSave={onRename} />
          {agent && <AgentControls agent={agent} closeOnly={closeOnly} onAct={onAct} />}
        </div>
      )}
      <StewardReport report={report} open={open} />
      {open && <StewardTalk bare report={report} ask={ask} prefs={prefs} autoLabel="Report when a run ends" autoTitle="Write a report each time a run ends (one model call each)" voiceTitle="Say it aloud when a run ends, and read each answer" />}
    </>
  );

  // On the pane page the status chip joins the top bar's row and the rest opens under it; until those spots exist there is nothing to show.
  if (slots) {
    if (!slots.lead || !slots.body) return null;
    return (
      <>
        {createPortal(
          <button className="steward-chip" aria-expanded={open} aria-label={`Status: ${status}. ${open ? "Hide" : "Show"} the details`} onClick={() => setOpen(!open)}><StatusChip status={status} /></button>,
          slots.lead,
        )}
        {createPortal(
          <section className="steward steward-docked" aria-label="Steward">
            {open && (
              <div className="steward-head">
                <span className="steward-text-col">{hint && <span className="steward-hint">{hint}</span>}{line}</span>
                {speaker}
              </div>
            )}
            {more}
          </section>,
          slots.body,
        )}
      </>
    );
  }

  return (
    <section className="steward" aria-label="Steward">
      <div className="steward-head">
        <span role="status"><StatusChip status={status} /></span>
        <button className="steward-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the details" : "Show quota, account, model and the steward"}>
          <span className="steward-text-col">
            {open && hint && <span className="steward-hint">{hint}</span>}
            {line}
          </span>
          <ChevronIcon up={open} />
        </button>
        {speaker}
      </div>
      {more}
    </section>
  );
}
