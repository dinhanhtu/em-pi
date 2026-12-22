import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { del, get, post, upload } from "../api.ts";
import { parseAnsi, type Style } from "../ansi.ts";
import { takeConsoleDraft } from "../consoleDraft.ts";
import { agentAsk, consoleGone, findAll, findLine, firstErrorLine, insertAt, keepLines, lineAt, markPieces, type LineRef, shellWord, stepHistory, took } from "../consoleLogic.ts";
import { copyText } from "../clipboard.ts";
import { usePoll } from "../hooks.ts";
import { projectOf, scrollEnds, sizeLabel, timeAgo } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import { ConsoleTerminal } from "../ui/ConsoleTerminal.tsx";
import { PaperclipIcon, BackIcon } from "../ui/icons.tsx";
import { GhostLayer } from "../ui/Ghost.tsx";
import { shellHistory } from "../ui/ghostSources.ts";
import { useGhost } from "../ui/useGhost.ts";
import "../ui/console.css";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { isUnreachable, subscribeOffline } from "../offline.ts";

interface Run { id: string; command: string; started: number; ended: number | null; exit: number | null; output: string; label: string; pinned: boolean; shortened: boolean; share?: { token: string; expires: number } | null }
interface RecentFile { path: string; mtime: number; size: number }

// Punctuation a phone keyboard hides behind its symbols page, and the words shell lines are built from.
const SNIPPETS = ["|", "/", "~", "-", "--", "&&", ">", "$", "*", '"', "'", ".", "../", "2>&1"];

const ansiStyle = (s: Style): CSSProperties => ({
  color: s.reverse ? s.bg : s.fg,
  backgroundColor: s.reverse ? s.fg : s.bg,
  fontWeight: s.bold ? 700 : undefined,
  opacity: s.dim ? 0.6 : undefined,
  textDecoration: s.underline ? "underline" : undefined,
});

/** Command output kept with its ANSI codes: rendered as coloured spans, never raw HTML. */
const plainOf = (text: string): string => parseAnsi(text).map((sp) => sp.text).join("");

/** `query` matches are marked; `cur` is the one (of this output's) being looked at, or -1. `only` keeps just the lines that match. */
const Ansi = memo(({ text, query, cur, only }: { text: string; query: string; cur: number; only: boolean }) => {
  const spans = useMemo(() => (only && query ? keepLines(parseAnsi(text), query) : parseAnsi(text)), [text, query, only]);
  if (only && query && spans.length === 0) return <span className="no-lines">No line matches.</span>;
  const starts = useMemo(() => findAll(spans.map((sp) => sp.text).join(""), query), [spans, query]);
  if (starts.length === 0) return <>{spans.map((sp, i) => <span key={i} style={ansiStyle(sp.style)}>{sp.text}</span>)}</>;
  let pos = 0;
  let k = 0;
  return <>{spans.map((sp, i) => {
    while (k < starts.length && starts[k]! + query.length <= pos) k++;
    const pieces = markPieces(sp.text, pos, starts, query.length, k);
    pos += sp.text.length;
    return <span key={i} style={ansiStyle(sp.style)}>{pieces.map((p, j) => p.hit < 0 ? p.text : <mark key={j} className={p.hit === cur ? "cur" : undefined}>{p.text}</mark>)}</span>;
  })}</>;
});

/** A run's output box. A running command's box follows its end while it is scrolled to the end; scrolled up, it holds still so older output can be read. */
/** The strip under a run's header for its public link: the warning before one is made, then the link with Copy, Send and Revoke. */
function ShareBar({ share, asking, onCreate, onCancel, onRevoke }: { share: { token: string; expires: number } | null; asking: boolean; onCreate: () => void; onCancel: () => void; onRevoke: () => void }) {
  const [copied, setCopied] = useState(false);
  if (share) {
    const url = `${location.origin}/s/${share.token}`;
    const mins = Math.max(1, Math.ceil((share.expires - Date.now()) / 60_000));
    return (
      <div className="share-bar">
        <input readOnly aria-label="Link to this output" value={url} onFocus={(e) => e.currentTarget.select()} />
        <small>Anyone with this link can read the output for {mins} more min.</small>
        <button onClick={() => void copyText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? "Copied" : "Copy link"}</button>
        {typeof navigator.share === "function" && <button onClick={() => void navigator.share({ url }).catch(() => undefined)}>Send{"\u2026"}</button>}
        <button onClick={onRevoke}>Revoke</button>
      </div>
    );
  }
  if (!asking) return null;
  return (
    <div className="share-bar">
      <small>Anyone with the link can read this output for 1 hour, without signing in. Check it for passwords and keys first.</small>
      <button onClick={onCreate}>Create link</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  );
}

/** The strip for naming a run: a field with the current label, Save (an empty field takes the name away) and Cancel. */
function LabelBar({ initial, onSave, onCancel }: { initial: string; onSave: (label: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(initial);
  return (
    <form className="label-bar" onSubmit={(e) => { e.preventDefault(); onSave(text.trim()); }}>
      <input aria-label="Name for this run" placeholder="Name this run" value={text} maxLength={80} autoFocus onChange={(e) => setText(e.target.value)} />
      <button type="submit">Save</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}

function RunOutput({ text, running, onLift, query, cur, only }: { text: string; running: boolean; onLift: (pre: HTMLPreElement) => void; query: string; cur: number; only: boolean }) {
  const box = useRef<HTMLPreElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && running && follow.current) el.scrollTop = el.scrollHeight;
  }, [text, running]);
  return (
    <pre ref={box} onScroll={(e) => { const t = e.currentTarget; follow.current = scrollEnds(t.scrollTop, t.scrollHeight, t.clientHeight).atBottom; }} onMouseUp={(e) => onLift(e.currentTarget)} onTouchEnd={(e) => onLift(e.currentTarget)}><Ansi text={text} query={query} cur={cur} only={only} /></pre>
  );
}

/** An answer to the command that is running: a prompt such as y/n waits on it, and Ctrl-D ends a command that reads until the end. */
function RunInput({ url, onError }: { url: string; onError: (m: string) => void }) {
  const [line, setLine] = useState("");
  const send = (body: { line: string } | { eof: true }) => post(url, body).then(() => undefined, (e: Error) => onError(e.message));
  return (
    <form className="run-input" onSubmit={(e) => { e.preventDefault(); void send({ line }).then(() => setLine("")); }}>
      <input type="text" aria-label="Answer the running command" placeholder="Answer…" value={line} onChange={(e) => setLine(e.target.value)} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
      <button type="button" onClick={() => void send({ line: "y" })}>y</button>
      <button type="button" onClick={() => void send({ line: "n" })}>n</button>
      <button type="submit">Send</button>
      <button type="button" aria-label="End the input (Ctrl-D)" onClick={() => void send({ eof: true })}>^D</button>
    </form>
  );
}

/** Commands run on this machine in the pane's project folder, their output kept as a log: no terminal screen. */
export function ConsoleView({ id }: { id: string }) {
  const base = `/api/panes/${encodeURIComponent(id)}/console`;
  // A command that is running is read often enough for its output to arrive as it is printed.
  const [live, setLive] = useState(false);
  const list = usePoll<{ cwd: string; runs: Run[] }>(base, live ? 300 : 1000, consoleGone);
  const [line, setLine] = useState(() => takeConsoleDraft() ?? ""); // a command sent here from a reply's code block
  const [at, setAt] = useState<number | null>(null); // a place in the history while stepping through it
  const [error, setError] = useState<string | null>(null);
  // The note above says the dashboard is down; the same failure in red below it is a second voice.
  const down = useSyncExternalStore(subscribeOffline, isUnreachable);
  const [recent, setRecent] = useState(false);
  const [full, setFull] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(0);
  const [sel, setSel] = useState<Record<string, string>>({}); // the part of a run's output the person selected
  const [sent, setSent] = useState<string | null>(null);
  const [selLine, setSelLine] = useState<Record<string, LineRef | null>>({}); // the line each run's held selection starts on
  const [naming, setNaming] = useState<string | null>(null); // the run whose label is being typed
  const [sharing, setSharing] = useState<string | null>(null); // the run asked about making a public link, before it is made
  const [marks, setMarks] = useState<Record<string, LineRef[]>>({}); // lines marked to come back to, per run
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set()); // runs shown as their header only
  const [menu, setMenu] = useState<string | null>(null); // the run whose actions are listed
  const [find, setFind] = useState<string | null>(null); // the text being looked for in the outputs; null while the bar is shut
  const [look, setAtMatch] = useState(Infinity); // the match looked at, counted over every run's output from the top; past the end means the last
  const [terminal, setTerminal] = useState(false); // a real shell instead of the log: commands that ask something need one; the log is where the page opens
  const field = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const runs = list.data?.runs ?? [];
  const running = runs.find((r) => r.ended === null);
  useEffect(() => setLive(running !== undefined), [running !== undefined]);
  // The list carries only the end of a run's output, which slides as a running command prints: to read back through it
  // without the top moving, a running command's whole output is fetched and kept current (and once more when it ends).
  const wholeKey = runs.filter((r) => full[r.id] !== undefined || (r.ended === null && r.shortened)).map((r) => `${r.id}:${r.ended ?? ""}`).join();
  useEffect(() => {
    const ids = wholeKey.split(",").filter(Boolean).map((k) => k.split(":") as [string, string]);
    const fetchWhole = (rid: string) => get<{ run: Run }>(`${base}/${rid}`).then((x) => setFull((f) => (f[rid] === x.run.output ? f : { ...f, [rid]: x.run.output })), () => undefined);
    ids.forEach(([rid]) => void fetchWhole(rid));
    const running = ids.filter(([, ended]) => ended === "").map(([rid]) => rid);
    if (running.length === 0) return;
    const t = setInterval(() => running.forEach((rid) => void fetchWhole(rid)), 1000);
    return () => clearInterval(t);
  }, [wholeKey, base]);
  const query = find ?? "";
  const [only, setOnly] = useState(false); // the output cut to the lines that match the search
  const counts = useMemo(() => runs.map((r) => (query && !folded.has(r.id) ? findAll(plainOf(full[r.id] ?? r.output), query).length : 0)), [runs, full, query, folded]);
  const total = counts.reduce((a, b) => a + b, 0);
  const here = Math.min(look, total - 1);
  const step1 = (d: 1 | -1) => setAtMatch(total === 0 ? 0 : (here + d + total) % total);
  useEffect(() => {
    if (query && total > 0) log.current?.querySelector("mark.cur")?.scrollIntoView({ block: "center" });
  }, [query, here, total > 0, only]);
  // The log follows its end while the reader is at the end; scrolling up to read holds it still.
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [list.data, terminal]);
  const history = runs.map((r) => r.command).reverse().filter((c, i, all) => all.indexOf(c) === i);
  const files = usePoll<{ files: RecentFile[] }>(recent ? `${base}/recent` : null);

  const put = (text: string, spaced = false) => {
    const el = field.current;
    const out = insertAt(line, el?.selectionStart ?? line.length, el?.selectionEnd ?? line.length, text, spaced);
    setLine(out.value);
    setAt(null);
    requestAnimationFrame(() => el?.setSelectionRange(out.caret, out.caret));
  };
  const ghost = useGhost(line, at === null, field, shellHistory, (command) => {
    setLine(command);
    requestAnimationFrame(() => field.current?.setSelectionRange(command.length, command.length));
  });
  const step = (dir: -1 | 1) => {
    const next = stepHistory(history, at ?? history.length, dir);
    setAt(next);
    setLine(history[next] ?? "");
  };
  const start = (command: string, fromBar: boolean) => {
    setError(null);
    post(base, { command }).then(() => { follow.current = true; if (fromBar) { setLine(""); setAt(null); } list.reload(); }, (err: Error) => setError(err.message));
  };
  const run = () => {
    const command = line.trim();
    if (command) start(command, true);
  };
  const attach = async (picked: FileList | null) => {
    for (const file of Array.from(picked ?? [])) {
      setUploading((n) => n + 1);
      try {
        const r = await upload<{ path: string }>(`${base}/upload?name=${encodeURIComponent(file.name)}`, file);
        put(shellWord(r.path), true);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (picker.current) picker.current.value = "";
  };
  // A phone keeps the selection only until the next tap, so it is remembered per run when the finger lifts off its output.
  // The line the selection starts on is kept with it, so "Mark this line" still knows it after the tap that clears the selection.
  const keepSel = (rid: string, pre: HTMLPreElement) => {
    const s = window.getSelection();
    const t = s?.toString() ?? "";
    setSel((m) => (m[rid] === t ? m : { ...m, [rid]: t }));
    let ref: LineRef | null = null;
    if (t && s && s.rangeCount > 0 && pre.contains(s.getRangeAt(0).startContainer)) {
      const upto = document.createRange();
      upto.selectNodeContents(pre);
      upto.setEnd(s.getRangeAt(0).startContainer, s.getRangeAt(0).startOffset);
      ref = lineAt(pre.textContent ?? "", upto.toString().length);
    }
    setSelLine((m) => (m[rid] === ref || (!m[rid] && !ref) ? m : { ...m, [rid]: ref }));
  };
  const [copied, setCopied] = useState<string | null>(null); // the run whose output was just copied
  // All the output the server kept, as the plain text a terminal would show (no colour codes), not only the end the list carries.
  const copyOutput = async (r: Run) => {
    try {
      const whole = full[r.id] ?? (r.shortened ? (await get<{ run: Run }>(`${base}/${r.id}`)).run.output : r.output);
      await copyText(plainOf(whole));
      setCopied(r.id);
      setTimeout(() => setCopied((c) => (c === r.id ? null : c)), 1500);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const [jump, setJump] = useState<{ id: string; n: number; mark?: LineRef } | null>(null); // a run whose output is to be scrolled to a line: a marked one, else its first error
  // Show the whole output (the list carries only the end), open the run if folded, then scroll there once it is drawn.
  const jumpTo = async (r: Run, mark?: LineRef) => {
    try {
      if (r.shortened && full[r.id] === undefined) {
        const x = await get<{ run: Run }>(`${base}/${r.id}`);
        setFull((f) => ({ ...f, [r.id]: x.run.output }));
      }
      setFolded((s) => { if (!s.has(r.id)) return s; const n = new Set(s); n.delete(r.id); return n; });
      setSent(null);
      setJump({ id: r.id, n: Date.now(), mark });
    } catch (err) {
      setError((err as Error).message);
    }
  };
  useEffect(() => {
    if (!jump) return;
    const sec = log.current?.querySelector<HTMLElement>(`section[data-run="${jump.id}"]`);
    const pre = sec?.querySelector("pre");
    const hit = pre && (jump.mark ? findLine(pre.textContent ?? "", jump.mark) : firstErrorLine(pre.textContent ?? ""));
    if (!sec || !pre || !hit) return setSent(jump.mark ? "That line is no longer in this output." : "No line in this output reads like an error.");
    // The text nodes are cut at every colour and match, so the line's ends are found by counting through them.
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let seen = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const len = node.nodeValue?.length ?? 0;
      if (seen <= hit.start && hit.start < seen + len) range.setStart(node, hit.start - seen);
      if (seen < hit.end && hit.end <= seen + len) { range.setEnd(node, hit.end - seen); break; }
      seen += len;
    }
    sec.scrollIntoView({ block: "start" });
    pre.scrollTop += range.getBoundingClientRect().top - pre.getBoundingClientRect().top - pre.clientHeight / 3;
    // Where the browser has the highlight API, the line is tinted so it can be told from its neighbours.
    const reg = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
    const Hl = (globalThis as unknown as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
    if (reg && Hl) {
      reg.delete(jump.mark ? "err-line" : "mark-line");
      reg.set(jump.mark ? "mark-line" : "err-line", new Hl(range));
    }
  }, [jump]);
  useEffect(() => () => void ["err-line", "mark-line"].forEach((n) => (CSS as unknown as { highlights?: Map<string, unknown> }).highlights?.delete(n)), []);
  const saveLabel = (r: Run, label: string) => {
    post(`${base}/${r.id}/label`, { label }).then(() => { setNaming(null); list.reload(); }, (e: Error) => setError(e.message));
  };
  const makeShare = (r: Run) => {
    post(`${base}/${r.id}/share`, {}).then(() => { setSharing(null); list.reload(); }, (e: Error) => setError(e.message));
  };
  const addMark = (rid: string) => {
    const ref = selLine[rid];
    if (!ref) return;
    setMarks((m) => {
      const have = m[rid] ?? [];
      return have.some((x) => x.text === ref.text && x.nth === ref.nth) || have.length >= 10 ? m : { ...m, [rid]: [...have, ref] };
    });
    setSelLine((m) => ({ ...m, [rid]: null }));
  };
  const askAgent = (r: Run) => {
    const part = (sel[r.id] ?? "").trim() || (full[r.id] ?? r.output).trim();
    if (!part) return setError("Select some of the output first, or the whole of it, to send.");
    setError(null);
    setSent(null);
    post(`/api/panes/${encodeURIComponent(id)}/reply`, { text: agentAsk(r.command, r.exit, part) })
      .then(() => setSent("Sent to the agent to fix."), (e: Error) => setError(e.message));
  };

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to pane" onClick={() => go(paneHash(id))}><BackIcon /></button>
        <h1>Console<small>{list.data?.cwd.split("/").filter(Boolean).pop() ?? id}</small></h1>
        <button aria-pressed={terminal} onClick={() => setTerminal(!terminal)}>Terminal</button>
        {!terminal && <button aria-pressed={find !== null} onClick={() => { setFind(find === null ? "" : null); setAtMatch(Infinity); }}>Find</button>}
        {!terminal && runs.some((r) => r.ended !== null && !r.pinned) && <button onClick={() => void del(base).then(list.reload, (e: Error) => setError(e.message))}>Clear log</button>}
        {!terminal && running && <button className="primary stop" onClick={() => void post(`${base}/${running.id}/stop`).then(list.reload, (e: Error) => setError(e.message))}>Stop</button>}
      </header>
      {terminal && list.data ? <ConsoleTerminal project={projectOf(list.data.cwd)} /> : <>
      <OfflineNote />
      {(error || (list.error && !down)) && <div className="error" role="alert">{error ?? list.error}</div>}
      {find !== null && (
        <form className="find-bar" role="search" onSubmit={(e) => { e.preventDefault(); step1(1); }}>
          <input type="search" aria-label="Find in the output" placeholder="Find in output…" value={find} autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => { setFind(e.target.value); setAtMatch(Infinity); }} />
          <small aria-live="polite">{query ? (total === 0 ? "none" : `${here + 1} of ${total}`) : ""}</small>
          <button type="button" className="only" aria-pressed={only} aria-label="Show only the lines that match" onClick={() => setOnly(!only)}>Only</button>
          <button type="button" aria-label="Earlier match" disabled={total === 0} onClick={() => step1(-1)}>{"\u25b2"}</button>
          <button type="button" aria-label="Later match" disabled={total === 0} onClick={() => step1(1)}>{"\u25bc"}</button>
        </form>
      )}
      {sent && <div className="notice" role="status">{sent}</div>}
      <div className="console-log" ref={log} onScroll={(e) => { const t = e.currentTarget; follow.current = scrollEnds(t.scrollTop, t.scrollHeight, t.clientHeight).atBottom; }}>
        {runs.length === 0 && !list.error && <div className="notice">Run a command in {list.data?.cwd ?? "the project folder"}. Its output stays here.</div>}
        {runs.map((r, i) => (
          <section key={r.id} data-run={r.id} className={`console-run${r.exit ? " failed" : ""}`}>
            <header>
              {(full[r.id] ?? r.output) && <button className="fold" aria-expanded={!folded.has(r.id)} aria-label={folded.has(r.id) ? "Show this output" : "Hide this output"} onClick={() => setFolded((s) => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })}>{folded.has(r.id) ? "\u25b8" : "\u25be"}</button>}
              {r.label && <b className="run-label">{r.label}</b>}
              <code>$ {r.command}</code>
              <small>{r.ended === null ? `running ${took(r.started, null)}` : `${r.exit === 0 ? "done" : `exit ${r.exit}`} · ${took(r.started, r.ended)}`}{r.pinned ? " · pinned" : ""}</small>
              {(full[r.id] ?? r.output) && <button aria-label="Copy all of this output" aria-live="polite" onClick={() => void copyOutput(r)}>{copied === r.id ? "Copied" : "Copy"}</button>}
              {r.ended !== null && r.exit !== 0 && (full[r.id] ?? r.output) && <button aria-label="Scroll to the first error line" onClick={() => void jumpTo(r)}>Error</button>}
              {r.ended === null ? (
                <button aria-label="Run again" onClick={() => setLine(r.command)}>Edit</button>
              ) : menu !== r.id ? (
                <>
                  <button aria-label="Run this command again" onClick={() => start(r.command, false)}>Rerun</button>
                  <button aria-expanded={false} aria-label="Actions for this run" onClick={() => setMenu(r.id)}>More {"\u25be"}</button>
                </>
              ) : (
                <>
                  {(full[r.id] ?? r.output) && <button aria-label="Send this output to the agent" onClick={() => { setMenu(null); askAgent(r); }}>Ask agent</button>}
                  <button aria-label="Run again" onClick={() => { setMenu(null); setLine(r.command); }}>Edit</button>
                  <button aria-label={r.label ? "Rename this run" : "Give this run a name"} onClick={() => { setMenu(null); setNaming(r.id); }}>{r.label ? "Rename" : "Label"}</button>
                  {(full[r.id] ?? r.output) && <button aria-label="Make a link to this output that anyone can open" onClick={() => { setMenu(null); setSharing(r.id); }}>Share link</button>}
                  {/* Shut after the click has run: removing the link mid-click could drop the download. */}
                  {(full[r.id] ?? r.output) && <a className="dl" data-track="Download this output" aria-label="Save this output as a text file" href={`${base}/${r.id}?download=1`} download onClick={() => setTimeout(() => setMenu(null), 0)}>Download</a>}
                  <button aria-pressed={r.pinned} aria-label={r.pinned ? "Let Clear log remove this run" : "Keep this run when the log is cleared"} onClick={() => { setMenu(null); void post(`${base}/${r.id}/pin`, { pinned: !r.pinned }).then(list.reload, (e: Error) => setError(e.message)); }}>{r.pinned ? "Unpin" : "Pin"}</button>
                  <button aria-label="Remove this run" onClick={() => { setMenu(null); void del(`${base}/${r.id}`).then(list.reload, (e: Error) => setError(e.message)); }}>Remove</button>
                  <button aria-label="Hide the list" onClick={() => setMenu(null)}>{"\u00d7"}</button>
                </>
              )}
            </header>
            {naming === r.id && <LabelBar initial={r.label} onSave={(label) => saveLabel(r, label)} onCancel={() => setNaming(null)} />}
            <ShareBar
              share={r.share && r.share.expires > Date.now() ? r.share : null}
              asking={sharing === r.id}
              onCreate={() => makeShare(r)}
              onCancel={() => setSharing(null)}
              onRevoke={() => void del(`${base}/${r.id}/share`).then(list.reload, (e: Error) => setError(e.message))}
            />
            {!folded.has(r.id) && (selLine[r.id] || (marks[r.id]?.length ?? 0) > 0) && (
              <div className="marks">
                {selLine[r.id] && <button aria-label="Mark the line the selection starts on" onClick={() => addMark(r.id)}>Mark line</button>}
                {marks[r.id]?.map((m, k) => (
                  <span key={`${m.nth}:${m.text}`} className="mark-chip">
                    <button aria-label={`Go to the marked line: ${m.text}`} onClick={() => void jumpTo(r, m)}>{m.text}</button>
                    <button aria-label="Remove this mark" onClick={() => setMarks((all) => ({ ...all, [r.id]: (all[r.id] ?? []).filter((_, j) => j !== k) }))}>{"\u00d7"}</button>
                  </span>
                ))}
              </div>
            )}
            {(full[r.id] ?? r.output) && !folded.has(r.id) && <RunOutput text={full[r.id] ?? r.output} running={r.ended === null} onLift={(pre) => keepSel(r.id, pre)} only={only} query={query} cur={here - counts.slice(0, i).reduce((a, b) => a + b, 0)} />}
            {r.ended === null && !folded.has(r.id) && <RunInput url={`${base}/${r.id}/input`} onError={setError} />}
            {r.shortened && full[r.id] === undefined && !folded.has(r.id) && (
              <button className="more" onClick={() => get<{ run: Run }>(`${base}/${r.id}`).then((x) => setFull((f) => ({ ...f, [r.id]: x.run.output })), (e: Error) => setError(e.message))}>Show all output</button>
            )}
          </section>
        ))}
      </div>
      {recent && (
        <div className="console-files" role="group" aria-label="Recent files">
          {!files.data && <div className="notice">Loading…</div>}
          {files.data?.files.length === 0 && <div className="notice">No files here.</div>}
          {files.data?.files.map((f) => (
            <button key={f.path} onClick={() => { put(shellWord(f.path), true); setRecent(false); }}><span>{f.path}</span><small>{sizeLabel(f.size)} · {timeAgo(f.mtime)}</small></button>
          ))}
        </div>
      )}
      <div className="keys" role="toolbar" aria-label="Command keys" onMouseDown={(e) => e.preventDefault()}>
        {running && <button className="interrupt" aria-label="Interrupt the running command (Ctrl-C)" onClick={() => void post(`${base}/${running.id}/input`, { interrupt: true }).then(() => undefined, (e: Error) => setError(e.message))}>^C</button>}
        <button aria-label="Previous command" onClick={() => step(-1)}>{"\u2191"}</button>
        <button aria-label="Next command" onClick={() => step(1)}>{"\u2193"}</button>
        {SNIPPETS.map((s) => <button key={s} aria-label={`Type ${s}`} onClick={() => put(s)}>{s}</button>)}
        <button aria-label="Clear the command" onClick={() => { setLine(""); setAt(null); }}>Clear</button>
      </div>
      <form className="console-input" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <input ref={picker} type="file" multiple hidden onChange={(e) => void attach(e.target.files)} />
        <button type="button" className="attach-btn" aria-label="Attach a file" disabled={uploading > 0} onClick={() => picker.current?.click()}><PaperclipIcon /></button>
        <button type="button" aria-pressed={recent} onClick={() => setRecent(!recent)}>Recent</button>
        <div className="console-field">
          <input ref={field} type="text" value={line} placeholder="command" aria-label="Command" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={(e) => { setLine(e.target.value); setAt(null); }} onKeyDown={ghost.onKeyDown} onSelect={ghost.sync} onScroll={ghost.sync} />
          <GhostLayer line={line} ghost={ghost} />
        </div>
        <button type="submit" className="primary" disabled={!line.trim()}>Run</button>
      </form>
      </>}
    </div>
  );
}
