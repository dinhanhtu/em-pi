import { useEffect, useState } from "react";
import type { Entry } from "../types.ts";
import { translateText } from "../translateLogic.ts";
import { CopyButton } from "./CopyButton.tsx";
import { SpeakButton } from "./SpeakButton.tsx";
import { Linkified } from "./Linkified.tsx";
import { Markdown } from "./Markdown.tsx";
import { REPLY_MODE_LABEL, splitReplyMode } from "../replyMode.ts";

const stamp = (ts: string) => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

function Images({ urls }: { urls: string[] }) {
  return (
    <div className="images">
      {urls.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" aria-label="Open image full size">
          <img src={u} loading="lazy" alt="Pasted image" />
        </a>
      ))}
    </div>
  );
}

const DiffLines = ({ diff }: { diff: string }) => (
  <pre className="diff-lines">{diff.split("\n").map((l, i) => <span key={i} className={`dl-${l[0] === "+" ? "add" : l[0] === "-" ? "del" : "note"}`}>{l + "\n"}</span>)}</pre>
);

type PinState = { on: boolean; toggle: () => void };

/** Shared footer for messages, opened tool results, and diffs: optional timestamp, Pin toggle, VI/EN (agent words only), Speak (messages only) and Copy button. */
const EntryFoot = ({ e, pin, copy, time, speak, lang }: { e: Entry; pin?: PinState; copy?: string; time?: string; speak?: string; lang?: { on: boolean; toggle: () => void } }) =>
  time || copy !== undefined || lang || (pin && e.at !== undefined) ? (
    <div className="msg-foot">
      {time ? <time>{time}</time> : <span />}
      {pin && e.at !== undefined && <button aria-pressed={pin.on} aria-label={pin.on ? "Unpin this entry" : "Pin this entry"} onClick={pin.toggle}>{pin.on ? "Unpin" : "Pin"}</button>}
      {lang && <button type="button" aria-pressed={lang.on} aria-label={lang.on ? "Read this message in English" : "Read this message in Vietnamese"} onClick={lang.toggle}>{lang.on ? "EN" : "VI"}</button>}
      {speak && <SpeakButton text={speak} />}
      {copy !== undefined && <CopyButton text={() => copy} onError={(m) => window.alert(m)} />}
    </div>
  ) : null;

export function Bubble({ e, hit = false, pin, project }: { e: Entry; hit?: boolean; pin?: PinState; project?: string }) {
  const mark = hit ? " hit" : "";
  const text = e.truncated ? `${e.text}\n… (truncated)` : e.text;
  // VI swaps this one message's words for the helper's translation, cached per text; a failed one goes back to English so a tap retries.
  const [inVi, setInVi] = useState(false);
  const [out, setOut] = useState<{ src: string; vi: string } | null>(null);
  useEffect(() => {
    if (!inVi || !project || out?.src === text) return;
    let dead = false;
    void translateText(text, project).then((t) => {
      if (dead) return;
      if (t) setOut({ src: text, vi: t });
      else setInVi(false);
    });
    return () => { dead = true; };
  }, [inVi, project, text]);
  const shown = inVi && out?.src === text ? out.vi : text;
  if (e.kind === "marker") return <div className="marker" data-mid={e.id}>— {e.text} —</div>;
  if (e.kind === "tool" && e.diff) {
    return (
      <details className={`msg tool diff${mark}`} data-mid={e.id} open={hit}>
        <summary data-track="Edit diff">{text}</summary>
        <DiffLines diff={e.diff} />
        <EntryFoot e={e} pin={pin} copy={e.diff} />
      </details>
    );
  }
  if (e.kind === "tool") {
    return (
      <div className={`msg tool${mark}`} data-mid={e.id}>
        {text}
        {e.images && <Images urls={e.images} />}
        <EntryFoot e={e} pin={pin} />
      </div>
    );
  }
  if (e.kind === "result" && e.diff) {
    return (
      <details className={`msg tool diff${mark}`} data-mid={e.id} open={hit}>
        <summary data-track="Edit diff">{text}</summary>
        <DiffLines diff={e.diff} />
        <EntryFoot e={e} pin={pin} copy={e.diff} />
      </details>
    );
  }
  if (e.kind === "result") {
    return (
      <details className={`result${mark}`} data-mid={e.id} open={!!e.images || hit}>
        <summary data-track="Tool result">{e.tool ?? "result"}{e.text.startsWith("error:") ? " (error)" : ""}</summary>
        {e.images && <Images urls={e.images} />}
        <pre>{text}</pre>
        <EntryFoot e={e} pin={pin} copy={e.text} />
      </details>
    );
  }
  // The reply-mode note the app puts in front of a message reads as a chip, as on the pane cards; Copy still has the full text.
  const sent = e.kind === "user" ? splitReplyMode(text) : null;
  return (
    <div className={`msg ${e.kind}${mark}`} data-mid={e.id}>
      {e.kind === "assistant" ? <Markdown text={shown} /> : sent ? <>{sent.mode && <span className="chip mode">{REPLY_MODE_LABEL[sent.mode]}</span>}<Linkified text={sent.body} /></> : <Linkified text={text} />}
      {e.images && <Images urls={e.images} />}
      <EntryFoot
        e={e}
        pin={pin}
        time={stamp(e.ts)}
        speak={e.kind === "user" ? splitReplyMode(e.text).body : e.text}
        copy={e.truncated ? `${e.text}\n… (cut short in the transcript view; Copy all has the whole message)` : shown}
        lang={e.kind === "assistant" && project ? { on: inVi, toggle: () => setInVi((v) => !v) } : undefined}
      />
    </div>
  );
}

export function ToolGroup({ entries, hitId, pinOf }: { entries: Entry[]; hitId?: string | null; pinOf?: (e: Entry) => PinState }) {
  const calls = entries.filter((e) => e.kind === "tool");
  const names = [...new Set(calls.map((e) => e.tool ?? e.text.split(":")[0]))].slice(0, 4).join(", ");
  return (
    <details className="tools" open={entries.some((e) => e.id === hitId)}>
      <summary data-track="Tool calls">{calls.length || entries.length} tool call{(calls.length || entries.length) === 1 ? "" : "s"}{names && ` · ${names}`}</summary>
      {entries.map((e) => <Bubble key={e.id} e={e} hit={e.id === hitId} pin={pinOf?.(e)} />)}
    </details>
  );
}
