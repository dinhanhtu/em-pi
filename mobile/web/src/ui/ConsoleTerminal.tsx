import { useEffect, useRef, useState, type RefObject } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { NO_MODS, type Mods } from "../keys.ts";
import { packDraft, paneGone } from "../logic.ts";
import type { Screen as ScreenData } from "../types.ts";
import { Composer } from "./Composer.tsx";
import { Screen } from "./Screen.tsx";
import { TermKeys } from "./TermKeys.tsx";

// One shell per project for as long as the page lives, so leaving Terminal for the log and back finds the same session.
const shells = new Map<string, string>();

/** A real shell in the project folder, its screen above its keys and input line: for what asks a question, as sudo does. */
export function ConsoleTerminal({ project, draft }: { project: string; draft: RefObject<string | null> }) {
  // The input line keeps its text under this key; written before the line mounts, and only once.
  const stage = (id: string) => {
    const raw = draft.current === null ? null : packDraft(draft.current, Date.now());
    draft.current = null;
    if (raw === null) return;
    try { localStorage.setItem(`cmd:${id}`, raw); } catch {}
  };
  const [paneId, setPaneId] = useState<string | null>(() => {
    const known = shells.get(project) ?? null;
    if (known) stage(known);
    return known;
  });
  const [error, setError] = useState<string | null>(null);
  const [mods, setMods] = useState<Mods>(NO_MODS);
  const opening = useRef(false);
  const base = paneId ? `/api/panes/${encodeURIComponent(paneId)}` : null;
  const screen = usePoll<ScreenData>(base && `${base}/screen?lines=120&color=1`, 1500);

  const open = () => {
    if (opening.current) return;
    opening.current = true;
    setError(null);
    post<{ paneId: string }>("/api/projects/open", { name: project }).then(
      (r) => { shells.set(project, r.paneId); stage(r.paneId); setPaneId(r.paneId); },
      (err: Error) => setError(err.message),
    ).finally(() => { opening.current = false; });
  };
  useEffect(() => { if (!paneId) open(); }, []);
  // A shell that was closed meanwhile is replaced by a new one.
  useEffect(() => {
    if (paneId && paneGone(screen.error)) { shells.delete(project); setPaneId(null); open(); }
  }, [screen.error]);

  const send = async (body: { line?: string; key?: string }): Promise<void | false> => {
    if (!base) return false;
    try {
      await post(`${base}/termkey`, body);
      setError(null);
      screen.reload();
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };
  return (
    <>
      {error && <div className="error" role="alert">{error}</div>}
      {paneId && base ? (
        <>
          <Screen text={screen.data?.lines ?? ""} />
          <Composer shell keyRow={(slots) => <TermKeys paneId={paneId} mods={mods} onMods={setMods} {...slots} />} onKeysShut={() => setMods(NO_MODS)} draftKey={`cmd:${paneId}`} onSend={(line) => send({ line })} working={false} onStop={() => {}} mods={mods} onModKey={(key) => { setMods(NO_MODS); void send({ key }); }} />
        </>
      ) : !error && <div className="notice">Opening a shell in {project}…</div>}
    </>
  );
}
