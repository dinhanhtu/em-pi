import { useState } from "react";
import { post } from "../api.ts";
import { usePoll, useStoredText } from "../hooks.ts";
import { agoLabel } from "../logic.ts";
import { ChevronIcon } from "./icons.tsx";

interface Entry { at: number; source: "routine" | "pane"; id: string; title: string; action: "answered" | "left"; answer?: string; why: string }
interface State { settings: { until: number | null; commit: boolean; choices: boolean; skip?: string[] }; active: boolean; log: Entry[] }

const FOR = [{ minutes: 60, label: "1 hour" }, { minutes: 240, label: "4 hours" }, { minutes: 720, label: "12 hours" }];
const LOG_SHOWN = 8;

/** Lets autopilot approve commit-and-push and take the agent's recommended option for a while; shows what it did and what it left for you. */
export function AutopilotCard() {
  const { data, reload } = usePoll<State>("/api/autopilot", 10_000);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const routines = usePoll<{ known?: { name: string }[] }>("/api/routines", 30_000);
  // Until tapped, open while it is on and closed while it is off; after a tap the last choice is kept on the phone.
  const [askedRaw, setAskedRaw] = useStoredText("em-pi.inbox.autopilot-open", "");
  const asked = askedRaw === "" ? null : askedRaw === "1";
  if (!data) return null;
  const { settings: s, active, log } = data;
  const open = asked ?? active;
  const change = async (body: object) => {
    setError(null);
    try {
      await post("/api/autopilot", body);
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const skip = s.skip ?? [];
  const names = [...new Set([...(routines.data?.known ?? []).map((k) => k.name), ...skip])].sort();
  const shown = showAll ? log : log.slice(0, LOG_SHOWN);
  return (
    <section className="card" aria-label="Autopilot">
      {/* Off is the usual state, and its options alone filled a phone's screen above the questions waiting for you. */}
      <button className="autopilot-sum" data-track="Autopilot" aria-expanded={open} onClick={() => setAskedRaw(open ? "0" : "1")}>
        <span className="autopilot-text">
          <span className="autopilot-title">Autopilot {active && s.until ? `· on until ${new Date(s.until).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "· off"}</span>
          {!open && !active && <span className="autopilot-hint">{log.length > 0 ? `${log.length} in its log · tap to turn it on for a while` : "Tap to turn it on for a while"}</span>}
        </span>
        <ChevronIcon up={open} />
      </button>
      {open && <>
      <div className="stats-foot">While on, it approves a "commit and push?" question and takes the option an agent marked recommended, in routines and in agent panes. A question that needs typing gets "do the best". It never approves a command the guard refused, and leaves anything with no recommendation here for you.</div>
      <div className="actions" role="group" aria-label="Turn autopilot on for">
        {FOR.map((f) => <button key={f.minutes} onClick={() => void change({ minutes: f.minutes })} style={{ minHeight: 44 }}>{active ? "Extend to" : "On for"} {f.label}</button>)}
        {active && <button className="danger" onClick={() => void change({ minutes: 0 })} style={{ minHeight: 44 }}>Turn off</button>}
      </div>
      <label className="snip-opt"><input type="checkbox" checked={s.commit} onChange={(e) => void change({ commit: e.target.checked })} /> Approve commit and push</label>
      <label className="snip-opt"><input type="checkbox" checked={s.choices} onChange={(e) => void change({ choices: e.target.checked })} /> Take the recommended option, and answer "do the best" where typing is needed</label>
      {names.length > 0 && (
        <div role="group" aria-label="Routines autopilot leaves to you">
          <div className="stats-foot">Leave these routines' questions to you:</div>
          {names.map((n) => (
            <label className="snip-opt" key={n}><input type="checkbox" checked={skip.includes(n)} onChange={(e) => void change({ skip: e.target.checked ? [...skip, n] : skip.filter((x) => x !== n) })} /> {n}</label>
          ))}
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {shown.length > 0 && (
        <div aria-label="What autopilot did">
          {shown.map((e) => (
            <div className="rank-row" key={`${e.at}-${e.id}`}>
              <div className="rank-head">
                <span className="rank-name">{e.title}</span>
                <span className="rank-sub">{agoLabel(e.at)}</span>
              </div>
              <div className="rank-sub">{e.action === "answered" ? `Autopilot answered: ${e.answer ?? ""} (${e.why})` : `Left for you: ${e.why}`}</div>
            </div>
          ))}
          {log.length > LOG_SHOWN && <button data-track="Autopilot log more or fewer" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${log.length}`}</button>}
        </div>
      )}
      </>}
    </section>
  );
}
