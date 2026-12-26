import { del } from "../api.ts";
import { connection } from "../connection.ts";
import { useBarInsets } from "../useBarInsets.ts";
import { usePoll } from "../hooks.ts";
import { agoLabel } from "../logic.ts";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import { BackIcon } from "../ui/icons.tsx";
import { AndroidNotify } from "../ui/AndroidNotify.tsx";
import { DigestSettings } from "../ui/DigestSettings.tsx";
import { NotifyPrefs } from "../ui/NotifyPrefs.tsx";
import { BusyPanes } from "../ui/GatePanes.tsx";
import { PairQr } from "../ui/PairQr.tsx";
import { useAsk } from "../ui/AskBox.tsx";
import { useState } from "react";
import type { Pane } from "../types.ts";

interface Device {
  id: string;
  name: string;
  createdAt: number;
  lastSeen: number;
  current: boolean;
}

/** Pair another device by QR code, and see or revoke the ones already paired. */
export function Devices() {
  const app = useBarInsets();
  const list = usePoll<{ devices: Device[] }>("/api/devices");
  const addresses = usePoll<{ url: string; tailnet?: string | null }>("/api/public-url");
  const panes = usePoll<Pane[]>("/api/panes", 10_000);
  const [error, setError] = useState<string | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const { ask, node } = useAsk();

  const revoke = async (d: Device) => {
    const question = d.current ? `Revoke ${d.name}? That is this device: it is signed out.` : `Revoke ${d.name}? It is signed out.`;
    if (!(await ask(question, "revoke the device"))) return;
    try {
      await del(`/api/devices/${d.id}`);
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const hostOf = (url?: string | null) => (url ? new URL(url).hostname : null);
  const via = addresses.data ? connection(location.hostname, hostOf(addresses.data.url), hostOf(addresses.data.tailnet)) : null;
  const others = list.data?.devices.filter((d) => !d.current).length ?? 0;
  const revokeOthers = async () => {
    const what = others === 1 ? "the other device" : `the other ${others} devices`;
    if (!(await ask(`Revoke ${what}? ${others === 1 ? "It is" : "They are"} signed out; this one stays.`, "revoke them"))) return;
    try {
      await del("/api/devices");
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Devices</h1>
      </header>
      <main className="content">
        {(error || list.error) && <div className="error" role="alert">{error ?? list.error}</div>}
        {via && (
          <div className="card connection">
            <strong>Connection: {via.label}</strong>
            <div className="sub">{via.host}</div>
            {via.hint && <div className="sub wrap">{via.hint}</div>}
          </div>
        )}
        <PairQr onPaired={list.reload} />
        <div className="toolbar chips">
          <button className="chip-btn" data-track="Notification settings" aria-expanded={notifyOpen} onClick={() => setNotifyOpen(!notifyOpen)}>Notifications {notifyOpen ? "\u25b4" : "\u25be"}</button>
        </div>
        {notifyOpen && (
          <>
            <AndroidNotify />
            <DigestSettings />
            <NotifyPrefs />
          </>
        )}
        <BusyPanes panes={panes.data ?? []} />
        <h2 className="section">Paired devices</h2>
        {others > 1 && (
          <div className="toolbar chips">
            <button className="chip-btn" data-track="Revoke the other devices" onClick={() => void revokeOthers()}>Revoke the other {others}</button>
          </div>
        )}
        {list.data?.devices.length === 0 && <div className="notice">No paired devices yet. This browser signed in with the access token.</div>}
        {list.data?.devices.map((d) => (
          <div className="card device" key={d.id}>
            <div>
              <strong>{d.name}</strong>
              {d.current && <span className="tag">this device</span>}
              <div className="sub">Paired {agoLabel(d.createdAt)} · last seen {agoLabel(d.lastSeen)}</div>
            </div>
            <button className="danger" onClick={() => void revoke(d)}>Revoke</button>
          </div>
        ))}
      </main>
      {node}
    </div>
  );
}
