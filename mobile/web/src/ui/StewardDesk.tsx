import { useEffect, useMemo, useRef } from "react";
import { useStoredFlag } from "../hooks.ts";
import { paneTitle } from "../logic.ts";
import { paneHash } from "../router.ts";
import { canSpeak } from "../speech.ts";
import { deskGlance, deskPlain, deskSummary, needLine, newlyWaiting } from "../stewardLogic.ts";
import type { Pane } from "../types.ts";
import { ChevronIcon, SpeakerIcon } from "./icons.tsx";
import { StewardCards } from "./StewardCards.tsx";
import { useAlertVoiceSwitch } from "./useAlertSpeech.ts";
import { useStewardNotify } from "./useStewardNotify.ts";
import { StewardReport, StewardTalk, useSpeaker, useStewardPrefs } from "./StewardTalk.tsx";
import { useSteward } from "./useSteward.ts";
import { useTellDirect } from "./useTellDirect.ts";
import { confirmTell, tryTell } from "../tell.ts";
import { startQuestion, tellDone } from "../tellLogic.ts";
import { useAsk } from "./AskBox.tsx";

const SHOWN = 3;

/**
 * One steward for all agent panes, above the list: how many need you and what each one asks (a tap opens it), which are
 * busy, a context nearly full or commits unpushed, and one report across them that a cheap model writes and that can be read
 * aloud. A typed or spoken question ("which first?", "check the koufu panes") is answered from the same list. It only reports.
 */
export function StewardDesk({ panes }: { panes: Pane[] }) {
  const { report, run, show } = useSteward("/api/steward");
  const tell = useTellDirect();
  const { ask: confirm, node } = useAsk();
  const [open, setOpen] = useStoredFlag("steward-desk-open", false);
  const prefs = useStewardPrefs();
  const { speaking, speak, toggle } = useSpeaker();
  const notify = useStewardNotify(prefs);
  const alerts = useAlertVoiceSwitch();
  const desk = useMemo(() => deskGlance(panes), [panes]);
  const hint = [desk.full.length ? `${desk.full.length} with a full context` : "", desk.unpushed.length ? `${desk.unpushed.length} not pushed` : ""].filter(Boolean).join(" \u00b7 ");

  // "tell raspberry to ..." needs no model: the words go to the pane they name, at once or on a tap of Send.
  const forward = async (q: string): Promise<string | null> => {
    try {
      const t = await tryTell(q);
      if (t?.kind === "match") {
        show(t.sent ? { asked: q, text: `Sent to ${t.name}: ${t.text}` } : { asked: q, text: `Ready for ${t.name}: tap Send.`, sends: [{ paneId: t.paneId, name: t.name, text: t.text }] });
        return t.sent ? `Sent to ${t.name}.` : `Ready for ${t.name}.`;
      }
      if (t?.kind === "start") {
        if (!t.sent) {
          show({ asked: q, text: `${t.project} has no agent running.` });
          if (!(await confirm(startQuestion(t), "start omp there"))) return `${t.project} has no agent running.`;
        }
        const done = t.sent ? t : await confirmTell(q);
        const said = tellDone(done) ?? "Not sent.";
        show({ asked: q, text: said });
        return said;
      }
      if (t?.kind === "ambiguous") {
        show({ asked: q, text: `That could be ${t.names.join(" or ")}: say which.` });
        return "That could be more than one pane: say which.";
      }
    } catch (err) {
      show({ state: "failed", asked: q, error: (err as Error).message });
      return "";
    }
    return null;
  };
  const ask = async (q: string) => {
    const sent = q ? await forward(q) : null;
    if (sent !== null) {
      if (sent && prefs.voice) speak(sent);
      return sent;
    }
    const text = await run(q, prefs.model.trim(), prefs.focus.trim());
    if (text && prefs.voice) speak(text);
    return text;
  };
  // A pane that starts waiting is worth a word: a model report when asked for, else the names (voice only).
  const before = useRef<Set<string> | null>(null);
  const latest = useRef({ ask, speak, prefs, alertsOn: alerts.on });
  latest.current = { ask, speak, prefs, alertsOn: alerts.on };
  useEffect(() => {
    const fresh = newlyWaiting(before.current, desk);
    before.current = new Set(desk.waiting.map((p) => p.paneId));
    if (fresh.length === 0) return;
    if (latest.current.prefs.auto) void latest.current.ask("");
    else if (latest.current.prefs.voice && !latest.current.alertsOn) latest.current.speak(`${fresh.map(paneTitle).join(", ")} ${fresh.length === 1 ? "needs" : "need"} you.`);
  }, [desk]);

  return (
    <section className="steward desk" aria-label="Steward for all panes">
      {node}
      <div className="steward-head">
        <button className="steward-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the steward's controls" : "Ask the steward about all panes, choose its model"}>
          <span className="steward-text-col">
            <span className="steward-title">{deskSummary(desk)}</span>
            {hint && <span className="steward-line">{hint}</span>}
          </span>
        </button>
        {canSpeak() && (
          <button className="icon-btn steward-icon" aria-label={speaking ? "Stop reading" : "Read the report aloud"} aria-pressed={speaking} data-track="Steward speak" onClick={() => toggle(report.state === "done" && report.text ? report.text : deskPlain(desk))}><SpeakerIcon stop={speaking} /></button>
        )}
        <button className="icon-btn steward-chev" aria-label={open ? "Hide the steward's controls" : "Show the steward's controls"} aria-expanded={open} onClick={() => setOpen(!open)}><ChevronIcon up={open} /></button>
      </div>
      {desk.waiting.slice(0, SHOWN).map((p) => (
        <a key={p.paneId} className="desk-need" data-track="Open pane" href={paneHash(p.paneId)}>
          <strong>{paneTitle(p)}</strong>
          {!p.name && p.sessionTitle && <small>{p.sessionTitle}</small>}
          <span>{needLine(p)}</span>
        </a>
      ))}
      {desk.waiting.length > SHOWN && <p className="sub">and {desk.waiting.length - SHOWN} more below</p>}
      <StewardReport report={report} open={open} />
      <StewardCards key={`cards-${report.at ?? 0}`} sends={report.sends} opens={report.opens} />
      {open && <StewardTalk report={report} ask={ask} prefs={prefs} tell={tell} autoLabel="Report when a pane needs me" autoTitle="Write a report each time a pane starts waiting for you (one model call each)" voiceTitle="Say who needs you when a pane starts waiting, and read each answer" alerts={canSpeak() ? alerts : undefined} notify={{ ...notify, title: "When an agent finishes or needs you, the notification says it in a sentence a cheap model writes (a few seconds later, even with the app closed)" }} />}
    </section>
  );
}
