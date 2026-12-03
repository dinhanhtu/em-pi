import { useState } from "react";
import { get, post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { go, terminalHash } from "../router.ts";
import type { Screen as ScreenData } from "../types.ts";
import { AgentControls } from "../ui/AgentControls.tsx";
import { Composer, QuickKeys } from "../ui/Composer.tsx";
import { OpenAgent } from "../ui/OpenAgent.tsx";
import { PaneImages } from "../ui/PaneImages.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { Screen } from "../ui/Screen.tsx";
import { SshPanel } from "../ui/SshPanel.tsx";

export function PaneView({ id }: { id: string }) {
  const base = `/api/panes/${encodeURIComponent(id)}`;
  const screen = usePoll<ScreenData>(`${base}/screen?lines=120&color=1`, 1500);
  const [message, setMessage] = useState<string | null>(null);
  const data = screen.data;

  const act = async <T,>(run: () => Promise<T>): Promise<T | undefined> => {
    setMessage(null);
    try {
      const out = await run();
      screen.reload();
      return out;
    } catch (err) {
      setMessage((err as Error).message);
    }
  };
  const transcript = () =>
    act(async () => {
      const s = await get<{ id: string }>(`${base}/session`);
      go(`#/session/${s.id}`);
    });

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>{data?.project ?? "Pane"}<small>{data?.label ?? id}</small></h1>
        {data?.agent && <button onClick={transcript}>Transcript</button>}
      </header>
      {(screen.error || message) && <div className="error" role="alert">{message ?? screen.error}</div>}
      <div className="pane-tools">
        <button onClick={() => go(terminalHash(id))}>Terminal</button>
        {data?.agent && <AgentControls agent={data.agent} onAct={(path) => act(() => post<{ paneClosed?: boolean }>(`${base}/${path}`, {}))} />}
        <SshPanel paneId={id} />
      </div>
      <Screen text={data?.lines ?? ""} />
      {data?.agent && <PaneImages paneId={id} />}
      {data?.interactive ? (
        <>
          <QuickKeys onKey={(key) => act(() => post(`${base}/key`, { key }))} />
          <Composer onSend={(text) => act(() => post(`${base}/send`, { text }))} />
        </>
      ) : (
        data && (data.launch ? <OpenAgent where={data.launch} onOpen={(agent) => act(() => post(`${base}/open`, { agent }))} /> : <div className="readonly">This pane is not running an agent: view only.</div>)
      )}
    </div>
  );
}
