import { useState } from "react";
import { go } from "../router.ts";
import { BackIcon } from "../ui/icons.tsx";
import { TranscriptBody, type Page } from "../ui/TranscriptBody.tsx";

export function Transcript({ id }: { id: string }) {
  const [page, setPage] = useState<Pick<Page, "project" | "title"> | null>(null);
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to sessions" onClick={() => go("#/sessions")}><BackIcon /></button>
        <h1>{page?.project ?? "Session"}<small>{page?.title}</small></h1>
      </header>
      <TranscriptBody id={id} onPage={(p) => setPage((old) => (old?.title === p.title && old.project === p.project ? old : { project: p.project, title: p.title }))} />
    </div>
  );
}
