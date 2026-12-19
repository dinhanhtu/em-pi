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

/**
 * A real shell in the project folder. Its terminal is the same live xterm as the Terminal page, so htop and nvim draw and take keys as
 * they do on a desktop; the Keys row sits under it. Where no browser terminal can open (no tmux) the shell's text screen
 * above a keys row and an input line stands in: enough for what asks a question, as sudo does, but not for a full-screen program.
 * The shell is a tmux window even where rex runs, since only tmux can have a browser terminal. `draft` is a command to leave on the prompt, taken once.
 */
export function ConsoleTerminal({ project, draft }: { project: string; draft: RefObject<string | null> }) {
  const [paneId, setPaneId] = useState<string | null>(shells.get(project) ?? null);
  const [src, setSrc] = useState<string | null>(null);
  const [plain, setPlain] = useState(false); // the text screen stands in for the terminal
  const [error, setError] = useState<string | null>(null);
  const [mods, setMods] = useState<Mods>(NO_MODS);
  const opening = useRef(false);
  const base = paneId ? `/api/panes/${encodeURIComponent(paneId)}` : null;
  const screen = usePoll<ScreenData>(plain && base ? `${base}/screen?lines=120&color=1` : null, 1500);

  const take = () => { const d = draft.current; draft.current = null; return d; };

  const open = () => {
    if (opening.current) return;
    opening.current = true;
    setError(null);
    post<{ paneId: string }>("/api/projects/open", { name: project, tmux: true }).then(
      (r) => { shells.set(project, r.paneId); setPaneId(r.paneId); },
      (err: Error) => setError(err.message),
    ).finally(() => { opening.current = false; });
  };
  useEffect(() => { if (!paneId) open(); }, []);

  // With the shell known: open its terminal and leave the draft on the prompt; if no terminal opens, use the text screen and its input line.
  useEffect(() => {
    if (!paneId) return;
    setSrc(null);
    setPlain(false);
    const root = `/api/panes/${encodeURIComponent(paneId)}`;
    const text = take();
    const usePlain = () => {
      setPlain(true);
      if (text === null) return;
      const raw = packDraft(text, Date.now());
      if (raw !== null) try { localStorage.setItem(`cmd:${paneId}`, raw); } catch {}
    };
    let live = true;
    post<{ url: string }>(`${root}/terminal`).then(
      (r) => {
        if (!live) return;
        setSrc(r.url);
        if (text !== null) void post(`${root}/termkey`, { draft: text }).catch((err: Error) => live && setError(err.message));
      },
      () => { if (live) usePlain(); },
    );
    return () => { live = false; };
  }, [paneId]);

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
      {!paneId && !error && <div className="notice">Opening a shell in {project}…</div>}
      {paneId && !src && !plain && !error && <div className="notice">Starting the terminal…</div>}
      {paneId && src && (
        <>
          <div className="terminal-wrap">
            <iframe className="terminal-frame" src={src} title={`Terminal in ${project}`} allow="clipboard-read; clipboard-write" />
          </div>
          <TermKeys paneId={paneId} />
        </>
      )}
      {paneId && plain && (
        <>
          <Screen text={screen.data?.lines ?? ""} />
          <Composer shell keyRow={(slots) => <TermKeys paneId={paneId} mods={mods} onMods={setMods} {...slots} />} onKeysShut={() => setMods(NO_MODS)} draftKey={`cmd:${paneId}`} onSend={(line) => send({ line })} working={false} onStop={() => {}} mods={mods} onModKey={(key) => { setMods(NO_MODS); void send({ key }); }} />
        </>
      )}
    </>
  );
}
