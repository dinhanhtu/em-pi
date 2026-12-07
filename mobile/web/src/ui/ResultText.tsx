import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { namesLinks, resultParts } from "../resultLinks.ts";

// One lookup per routine however many result lines name it: History has a row for each run.
const remotes = new Map<string, Promise<string | null>>();
const remoteOf = (routine: string): Promise<string | null> => {
  let p = remotes.get(routine);
  if (!p) {
    p = get<{ git: { remote: string | null } | null }>(`/api/routines/${encodeURIComponent(routine)}/git`).then((r) => r.git?.remote ?? null, () => null);
    remotes.set(routine, p);
    // A failed or empty answer is asked again on the next visit rather than remembered for the life of the page.
    void p.then((r) => r === null && remotes.delete(routine));
  }
  return p;
};

/** A run's result with its commit and CI run as links to GitHub, once the project's remote is known; plain text until then. */
export function ResultText({ routine, text }: { routine: string; text: string }) {
  const [remote, setRemote] = useState<string | null>(null);
  const linked = namesLinks(text);
  useEffect(() => {
    if (!linked) return;
    let alive = true;
    void remoteOf(routine).then((r) => alive && setRemote(r));
    return () => { alive = false; };
  }, [routine, linked]);
  return (
    <>
      {resultParts(text, remote).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noreferrer noopener" style={{ color: "inherit" }}>{p.text}</a> : p.text))}
    </>
  );
}
