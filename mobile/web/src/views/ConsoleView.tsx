import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { del, get, post, upload } from "../api.ts";
import { takeConsoleDraft } from "../consoleDraft.ts";
import { agentAsk, consoleGone, findAll, insertAt, lineAt, type LineRef, needsTerminal, shellWord, stepHistory, took } from "../consoleLogic.ts";
import { copyText } from "../clipboard.ts";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { projectOf, scrollEnds, sizeLabel, timeAgo } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import type { Pane } from "../types.ts";
import { ActivityStrip } from "../ui/ActivityStrip.tsx";
import { ConsoleTerminal } from "../ui/ConsoleTerminal.tsx";
import { GatePanes } from "../ui/GatePanes.tsx";
import { LabelBar, plainOf, RunInput, RunOutput, ShareBar, type Run } from "../ui/ConsoleParts.tsx";
import { useLineJump, type LineJump } from "../ui/useLineJump.ts";
import { PaperclipIcon, BackIcon } from "../ui/icons.tsx";
import { GhostLayer } from "../ui/Ghost.tsx";
import { shellHistory } from "../ui/ghostSources.ts";
import { useGhost } from "../ui/useGhost.ts";
import "../ui/console.css";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { isUnreachable, subscribeOffline } from "../offline.ts";

interface RecentFile { path: string; mtime: number; size: number }

// Punctuation a phone keyboard hides behind its symbols page, and the words shell lines are built from.
const SNIPPETS = ["|", "/", "~", "-", "--", "&&", ">", "$", "*", '"', "'", ".", "../", "2>&1"];

/** The folder a Console runs in comes from a pane, or from a project named directly (the global Console, which needs no open pane). */
type Owner = { id: string; project?: undefined; above?: undefined } | { id?: undefined; project: string; above: ReactNode };

/** How a run stands: running for how long, or its exit and how long it took. Shown in the header and under the output box, which stays in view when the header has scrolled away. */
const runStatus = (r: Run) => (r.ended === null ? `running ${took(r.started, null)}` : `${r.exit === 0 ? "done" : `exit ${r.exit}`} \u00b7 ${took(r.started, r.ended)}`);

/** Commands run on this machine in the pane's project folder, their output kept as a log: no terminal screen. */
export function ConsoleView({ id, project, above }: Owner) {
  const base = project !== undefined ? `/api/projects/${encodeURIComponent(project)}/console` : `/api/panes/${encodeURIComponent(id)}/console`;
  // A command that is running is read often enough for its output to arrive as it is printed.
  const [live, setLive] = useState(false);
  const list = usePoll<{ cwd: string; project?: string | null; runs: Run[] }>(base, live ? 300 : 1000, consoleGone);
  const panes = usePoll<Pane[]>("/api/panes", 10_000);
  const mine = id === undefined ? undefined : panes.data?.find((p) => p.paneId === id);
  const [line, setLine] = useState(() => takeConsoleDraft() ?? ""); // a command sent here from a reply's code block
  const [at, setAt] = useState<number | null>(null); // a place in the history while stepping through it
  const [error, setError] = useState<string | null>(null);
  // The note above says the dashboard is down; the same failure in red below it is a second voice.
  const down = useSyncExternalStore(subscribeOffline, isUnreachable);
  const [recent, setRecent] = useState(false);
  const [tools, setTools] = useState(false);
  // Shut by default, like the pane composer: the key row costs the screen a line, so it opens from the + tray and stays as left.
  const [keysOpen, setKeysOpen] = useStoredFlag("console-keys-open", false);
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
  const [handed, setHanded] = useState<string | null>(null); // a command waiting for the shell to open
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
  const [answered, setAnswered] = useState(0); // goes up when an answer goes to a running command
  useLayoutEffect(() => {
    const el = log.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [list.data, terminal, answered]);
  // The keyboard opening shortens the log; a reader at its end is carried along instead of left above the new bottom.
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (follow.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, [terminal]);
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
    if (needsTerminal(command)) {
      // sudo asks for a password, which the log cannot read: the shell pane runs it
      setHanded(command);
      setTerminal(true);
      if (fromBar) { setLine(""); setAt(null); }
      return;
    }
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
  const [jump, setJump] = useState<LineJump | null>(null);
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
  useLineJump(jump, log, setSent);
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
    if (id === undefined) return;
    post(`/api/panes/${encodeURIComponent(id)}/reply`, { text: agentAsk(r.command, r.exit, part) })
      .then(() => setSent("Sent to the agent to fix."), (e: Error) => setError(e.message));
  };

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label={id === undefined ? "Back" : "Back to pane"} onClick={() => (id !== undefined ? go(paneHash(id)) : window.history.length > 1 ? window.history.back() : go(backTabHash()))}><BackIcon /></button>
        <h1>Console<small>{list.data?.cwd.split("/").filter(Boolean).pop() ?? project ?? id}</small></h1>
        <button aria-pressed={terminal} onClick={() => setTerminal(!terminal)}>Terminal</button>
        {!terminal && <button aria-pressed={find !== null} onClick={() => { setFind(find === null ? "" : null); setAtMatch(Infinity); }}>Find</button>}
        {!terminal && runs.some((r) => r.ended !== null && !r.pinned) && <button onClick={() => void del(base).then(list.reload, (e: Error) => setError(e.message))}>Clear log</button>}
        {!terminal && running && <button className="primary stop" onClick={() => void post(`${base}/${running.id}/stop`).then(list.reload, (e: Error) => setError(e.message))}>Stop</button>}
      </header>
      {above}
      {/* Not over the real shell, which needs the whole height. A pane's own Console shows that agent; the global one, the agents in its folder. */}
      {!terminal && <div className="console-agents">{id === undefined ? <GatePanes panes={panes.data ?? []} folder={list.data?.cwd ?? null} /> : mine && <ActivityStrip pane={mine} />}</div>}
      {terminal && list.data ? <ConsoleTerminal project={list.data.project ?? projectOf(list.data.cwd)} first={handed} onFirst={() => setHanded(null)} /> : <>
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
              <small>{runStatus(r)}{r.pinned ? " · pinned" : ""}</small>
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
                  {id !== undefined && (full[r.id] ?? r.output) && <button aria-label="Send this output to the agent" onClick={() => { setMenu(null); askAgent(r); }}>Ask agent</button>}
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
            {(full[r.id] ?? r.output) && !folded.has(r.id) && (
              // The button sits on the box, not in the scrolling text, so it stays in reach while a long output is read; the header's scrolls away.
              <div className="run-out">
                <RunOutput text={full[r.id] ?? r.output} running={r.ended === null} onLift={(pre) => keepSel(r.id, pre)} only={only} query={query} cur={here - counts.slice(0, i).reduce((a, b) => a + b, 0)} sent={answered} />
                <button className="out-copy" aria-label="Copy all of this output" onClick={() => void copyOutput(r)}>{copied === r.id ? "Copied" : "Copy"}</button>
                <small className="out-status">{runStatus(r)}</small>
              </div>
            )}
            {r.ended === null && !folded.has(r.id) && <RunInput url={`${base}/${r.id}/input`} onError={setError} onSent={() => { follow.current = true; setAnswered((n) => n + 1); }} />}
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
      {keysOpen && <div className="keys" role="toolbar" aria-label="Command keys" onMouseDown={(e) => e.preventDefault()}>
        {running && <button className="interrupt" aria-label="Interrupt the running command (Ctrl-C)" onClick={() => void post(`${base}/${running.id}/input`, { interrupt: true }).then(() => undefined, (e: Error) => setError(e.message))}>^C</button>}
        <button aria-label="Previous command" onClick={() => step(-1)}>{"\u2191"}</button>
        <button aria-label="Next command" onClick={() => step(1)}>{"\u2193"}</button>
        {SNIPPETS.map((s) => <button key={s} aria-label={`Type ${s}`} onClick={() => put(s)}>{s}</button>)}
        <button aria-label="Clear the command" onClick={() => { setLine(""); setAt(null); }}>Clear</button>
      </div>}
      <form className="console-input" data-tools={tools ? "open" : "shut"} onSubmit={(e) => { e.preventDefault(); run(); }}>
        <input ref={picker} type="file" multiple hidden onChange={(e) => void attach(e.target.files)} />
        <button type="button" className="attach-btn composer-more" aria-expanded={tools} aria-label={tools ? "Hide attach, key row and recent files" : "Show attach, key row and recent files"} onClick={() => setTools(!tools)}>{tools ? "\u00d7" : "+"}</button>
        <span className="composer-tools" hidden={!tools}>
          <button type="button" className="attach-btn" aria-label="Attach a file" disabled={uploading > 0} onClick={() => { picker.current?.click(); setTools(false); }}><PaperclipIcon /></button>
          <button type="button" className="attach-btn" aria-pressed={keysOpen} aria-label={keysOpen ? "Hide the key row" : "Show the key row"} onClick={() => { setKeysOpen(!keysOpen); setTools(false); }}>{"\u2328"}</button>
          <button type="button" aria-pressed={recent} onClick={() => { setRecent(!recent); setTools(false); }}>Recent</button>
        </span>
        <div className="console-field">
          <input ref={field} type="text" value={line} placeholder="Run a command" aria-label="Command" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" onChange={(e) => { setLine(e.target.value); setAt(null); }} onKeyDown={ghost.onKeyDown} onSelect={ghost.sync} onScroll={ghost.sync} />
          <GhostLayer line={line} ghost={ghost} />
        </div>
        <button type="submit" className="primary" disabled={!line.trim()}>Run</button>
      </form>
      </>}
    </div>
  );
}
