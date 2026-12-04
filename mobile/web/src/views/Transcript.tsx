import { useState } from "react";
import { go } from "../router.ts";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { TranscriptBody, type Page } from "../ui/TranscriptBody.tsx";

export function Transcript({ id, jump }: { id: string; jump?: { at: number; hit: string } }) {
  const [page, setPage] = useState<Pick<Page, "project" | "title"> | null>(null);
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label={jump ? "Back to pinned messages" : "Back to sessions"} onClick={() => go(jump ? "#/pins" : "#/sessions")}><BackIcon /></button>
        <h1>{page?.project ?? "Session"}<small>{page?.title}</small></h1>
      </header>
      <OfflineNote />
      <TranscriptBody id={id} jump={jump} onPage={(p) => setPage((old) => (old?.title === p.title && old.project === p.project ? old : { project: p.project, title: p.title }))} />
    </div>
  );
}
