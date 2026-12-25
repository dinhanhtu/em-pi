import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { agoLabel } from "../logic.ts";

export interface OsNotice {
  id: string;
  at: number;
  app: string;
  title: string;
  body: string;
  readAt: number | null;
}

/** What the PC's voice agent forwarded from the desktop's notification daemon: tick several and mark them read together. */
export function OsNotices() {
  const list = usePoll<{ notices: OsNotice[] }>("/api/os-notices", 10_000);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showRead, setShowRead] = useState(false);
  const all = list.data?.notices ?? [];
  const unread = all.filter((n) => n.readAt === null);
  const read = all.filter((n) => n.readAt !== null);

  // A notice another device marked read must not stay ticked here.
  useEffect(() => {
    setPicked((prev) => {
      const keep = new Set(unread.filter((n) => prev.has(n.id)).map((n) => n.id));
      return keep.size === prev.size ? prev : keep;
    });
  }, [list.data]);

  if (all.length === 0) return null;

  const act = async (path: string, body?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await post(path, body);
      setPicked(new Set());
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const everyPicked = unread.length > 0 && picked.size === unread.length;

  return (
    <>
      <div className="section-label">From your PC{unread.length > 0 ? ` \u00b7 ${unread.length}` : ""}</div>
      {error && <div className="error" role="alert">{error}</div>}
      {unread.length > 0 && (
        <div className="actions">
          <button data-track="Select all PC notices" disabled={busy} onClick={() => setPicked(everyPicked ? new Set() : new Set(unread.map((n) => n.id)))} style={{ minHeight: 44 }}>
            {everyPicked ? "Select none" : "Select all"}
          </button>
          <button data-track="Mark PC notices read" className="primary" disabled={busy || picked.size === 0} onClick={() => void act("/api/os-notices/read", { ids: [...picked] })} style={{ minHeight: 44 }}>
            {picked.size > 0 ? `Mark ${picked.size} read` : "Mark read"}
          </button>
        </div>
      )}
      {unread.map((n) => (
        <label key={n.id} className="card" data-track="PC notice" style={{ display: "flex", alignItems: "flex-start", gap: 10, minHeight: 44 }}>
          <input type="checkbox" checked={picked.has(n.id)} onChange={() => toggle(n.id)} aria-label={`Select: ${n.title || n.body}`} style={{ marginTop: 4, flexShrink: 0 }} />
          <span style={{ minWidth: 0 }}>
            <span className="sub" style={{ display: "block" }}>{[n.app, agoLabel(n.at)].filter(Boolean).join(" \u00b7 ")}</span>
            {n.title && <strong style={{ display: "block", overflowWrap: "anywhere" }}>{n.title}</strong>}
            {n.body && <span style={{ display: "block", overflowWrap: "anywhere" }}>{n.body}</span>}
          </span>
        </label>
      ))}
      {read.length > 0 && (
        <div className="actions">
          <button aria-expanded={showRead} onClick={() => setShowRead(!showRead)} style={{ minHeight: 44 }}>{showRead ? "Hide read" : `Read \u00b7 ${read.length}`}</button>
          {showRead && <button data-track="Clear read PC notices" disabled={busy} onClick={() => void act("/api/os-notices/clear")} style={{ minHeight: 44 }}>Clear read</button>}
        </div>
      )}
      {showRead && read.map((n) => (
        <div key={n.id} className="card" style={{ opacity: 0.6 }}>
          <div className="sub">{[n.app, agoLabel(n.at)].filter(Boolean).join(" \u00b7 ")}</div>
          {n.title && <strong style={{ overflowWrap: "anywhere" }}>{n.title}</strong>}
          {n.body && <div style={{ overflowWrap: "anywhere" }}>{n.body}</div>}
        </div>
      ))}
    </>
  );
}
