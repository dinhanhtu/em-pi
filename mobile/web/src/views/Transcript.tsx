import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { projectOf } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import { HandoverBar } from "../ui/HandoverBar.tsx";
import { ResumeButton } from "../ui/ResumeButton.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { TranscriptBody, type Page } from "../ui/TranscriptBody.tsx";
import type { Jump, OpenSession, Pane } from "../types.ts";

type Shown = Pick<Page, "project" | "title" | "agent" | "parent">;

export function Transcript({ id, jump }: { id: string; jump?: Jump }) {
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [page, setPage] = useState<Shown | null>(null);
  const open = usePoll<{ sessions: OpenSession[] }>("/api/sessions/open", 10000);
  const openHere = open.data?.sessions.find((o) => o.id === id);
  const panes = usePoll<Pane[]>(asking && !openHere ? "/api/panes" : null);
  // The same agent already running in this folder: resuming would start a second one beside it.
  const running = page && asking && !openHere ? panes.data?.find((p) => p.agent === (page.agent ?? "omp") && projectOf(p.cwd) === page.project) : undefined;
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label={jump && !jump.q ? "Back to pinned messages" : "Back to sessions"} onClick={() => go(jump && !jump.q ? "#/pins" : "#/sessions")}><BackIcon /></button>
        <h1>{page?.project ?? "Session"}<small>{page?.title}</small></h1>
        {openHere
          ? <button className="primary" data-track="Open pane" title={`Open pane ${openHere.label}`} onClick={() => go(paneHash(openHere.paneId))}>Open pane</button>
          : page && !page.parent && <ResumeButton id={id} onError={setResumeError} onAsk={setAsking} />}
      </header>
      {running && <div className="notice">{running.agent} is already running in this folder. <a href={paneHash(running.paneId)}>Open it</a>, or tap again to start another.</div>}
      {page && !page.parent && <HandoverBar id={id} agent={page.agent ?? "omp"} onError={setResumeError} />}
      {resumeError && <div className="error" role="alert">Could not start it: {resumeError}</div>}
      <OfflineNote />
      <TranscriptBody id={id} jump={jump} onPage={(p) => setPage((old) => (old?.title === p.title && old.project === p.project && old.agent === p.agent && old.parent?.id === p.parent?.id ? old : { project: p.project, title: p.title, agent: p.agent, parent: p.parent }))} />
    </div>
  );
}
