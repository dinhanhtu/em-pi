import { useState } from "react";
import { go } from "../router.ts";
import { ResumeButton } from "../ui/ResumeButton.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { TranscriptBody, type Page } from "../ui/TranscriptBody.tsx";
import type { Jump } from "../types.ts";

export function Transcript({ id, jump }: { id: string; jump?: Jump }) {
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [page, setPage] = useState<Pick<Page, "project" | "title"> | null>(null);
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label={jump && !jump.q ? "Back to pinned messages" : "Back to sessions"} onClick={() => go(jump && !jump.q ? "#/pins" : "#/sessions")}><BackIcon /></button>
        <h1>{page?.project ?? "Session"}<small>{page?.title}</small></h1>
        <ResumeButton id={id} onError={setResumeError} />
      </header>
      {resumeError && <div className="error" role="alert">Could not resume: {resumeError}</div>}
      <OfflineNote />
      <TranscriptBody id={id} jump={jump} onPage={(p) => setPage((old) => (old?.title === p.title && old.project === p.project ? old : { project: p.project, title: p.title }))} />
    </div>
  );
}
