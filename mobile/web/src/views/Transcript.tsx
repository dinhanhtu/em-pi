import { useCallback, useEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { go } from "../router.ts";
import { groupEntries, splitLabel, totalsLabel } from "../logic.ts";
import type { Entry, SessionRow } from "../types.ts";
import { BackIcon } from "../ui/icons.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { SubAgents } from "../ui/SubAgents.tsx";

interface Page {
  project: string;
  title: string;
  agent?: string;
  agentName?: string;
  parent?: { id: string; title: string };
  totals?: { cost: number | null; tokens: number; own?: number; subagents?: number };
  children?: SessionRow[];
  entries: Entry[];
  cursor: number | null;
}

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

function Bubble({ e }: { e: Entry }) {
  const text = e.truncated ? `${e.text}\n… (truncated)` : e.text;
  if (e.kind === "marker") return <div className="marker">— {e.text} —</div>;
  if (e.kind === "tool") {
    return (
      <div className="msg tool">
        {text}
        {e.images && <Images urls={e.images} />}
      </div>
    );
  }
  if (e.kind === "result") {
    return (
      <details className="result" open={!!e.images}>
        <summary>{e.tool ?? "result"}{e.text.startsWith("error:") ? " (error)" : ""}</summary>
        {e.images && <Images urls={e.images} />}
        <pre>{text}</pre>
      </details>
    );
  }
  return (
    <div className={`msg ${e.kind}`}>
      {e.kind === "assistant" ? <Markdown text={text} /> : text}
      {e.images && <Images urls={e.images} />}
      <time>{stamp(e.ts)}</time>
    </div>
  );
}

function ToolGroup({ entries }: { entries: Entry[] }) {
  const calls = entries.filter((e) => e.kind === "tool");
  const names = [...new Set(calls.map((e) => e.tool ?? e.text.split(":")[0]))].slice(0, 4).join(", ");
  return (
    <details className="tools">
      <summary>{calls.length || entries.length} tool call{(calls.length || entries.length) === 1 ? "" : "s"}{names && ` · ${names}`}</summary>
      {entries.map((e) => <Bubble key={e.id} e={e} />)}
    </details>
  );
}

export function Transcript({ id }: { id: string }) {
  const [page, setPage] = useState<Page | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const autoLoads = useRef(0);

  const load = useCallback(async (before: number | null, replace: boolean) => {
    setBusy(true);
    setError(null);
    const el = box.current;
    const prevHeight = el?.scrollHeight ?? 0;
    try {
      const q = new URLSearchParams({ limit: "40" });
      if (before !== null) q.set("before", String(before));
      const next = await get<Page>(`/api/sessions/${id}?${q}`);
      setPage(next);
      setEntries((old) => (replace ? next.entries : [...next.entries, ...old]));
      requestAnimationFrame(() => {
        if (!el) return;
        el.scrollTop = replace ? el.scrollHeight : el.scrollHeight - prevHeight;
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }, [id]);

  useEffect(() => {
    setEntries([]);
    autoLoads.current = 0;
    void load(null, true);
  }, [load]);

  // A newest page made only of tool calls shows nothing readable: page back a few times to reach real messages.
  useEffect(() => {
    const messages = entries.filter((e) => e.kind === "user" || e.kind === "assistant").length;
    if (busy || page?.cursor == null || messages >= 6 || autoLoads.current >= 5) return;
    autoLoads.current++;
    void load(page.cursor, false);
  }, [busy, page, entries, load]);

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to sessions" onClick={() => go("#/sessions")}><BackIcon /></button>
        <h1>{page?.project ?? "Session"}<small>{page?.title}</small></h1>
        <button onClick={() => { autoLoads.current = 0; void load(null, true); }} disabled={busy}>Latest</button>
      </header>
      {page?.parent && (
        <a className="totals-bar parent-link" href={`#/session/${page.parent.id}`}>
          {page.agentName ? `${page.agentName} sub-agent` : "Sub-agent"} of · {page.parent.title}
        </a>
      )}
      {page?.totals && page.totals.tokens > 0 && (
        <div className="totals-bar">
          Session total · {totalsLabel(page.totals)}
          {splitLabel(page.totals) && <div className="sub">{splitLabel(page.totals)}</div>}
        </div>
      )}
      {!!page?.children?.length && <div className="totals-bar"><SubAgents rows={page.children} /></div>}
      <div className="content" ref={box}>
        {error && <div className="error" role="alert">Could not load transcript: {error}</div>}
        {page?.cursor != null && <button className="chip-btn" style={{ width: "100%", marginBottom: 8 }} disabled={busy} onClick={() => load(page.cursor, false)}>Load earlier</button>}
        {groupEntries(entries).map((b) => (b.type === "tools" ? <ToolGroup key={b.entries[0]!.id} entries={b.entries} /> : <Bubble key={b.entry.id} e={b.entry} />))}
        {page && entries.length === 0 && <div className="notice">Nothing to show yet.</div>}
        {busy && entries.length === 0 && <div className="notice">Loading…</div>}
      </div>
    </div>
  );
}
