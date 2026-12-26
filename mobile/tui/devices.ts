// The phone's Devices screen in the text client: the phones and browsers paired with the dashboard, and the revoke that signs a
// lost one out, and pairing a new one with a QR code. A client that signed in with the shared token is no paired device itself,
// so "the others" is every pairing here; the server says which one is this client's when it has a device token.

import { connection, type Connection } from "../web/src/connection.ts";
import { agoLabel } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import { busyStrips } from "./activity.ts";
import type { Api } from "./api.ts";
import { pairHint, pairLines, type PairCode } from "./pair-qr.ts";
import { selectRow, t } from "./theme.ts";
import { wrap } from "./term.ts";
import { windowStart } from "./views.ts";

export const DEVICES_PATH = "/api/devices";
const ADDRESSES_PATH = "/api/public-url";

export interface DeviceItem {
  id: string;
  name: string;
  createdAt: number;
  lastSeen: number;
  current: boolean;
}

export interface DevicesState {
  devices: DeviceItem[];
  sel: number;
  /** How this client reaches the server, as the phone's Devices card says it; absent when the server did not give its addresses. */
  via?: Connection;
  /** The pairing code on screen, which takes the whole screen until it is closed. */
  pair?: PairCode;
}

export const startDevices = (devices: DeviceItem[], via?: Connection): DevicesState => ({ devices, sel: 0, via });

/** Which of the server's addresses this client was started with; the address list is only a nicety, so a server that will not give it leaves the card out. */
export async function connectionOf(api: Api): Promise<Connection | undefined> {
  const a = await api.get<{ url?: string; tailnet?: string | null }>(ADDRESSES_PATH).catch(() => null);
  const hostOf = (url?: string | null) => (url ? new URL(url).hostname : null);
  try {
    return a ? connection(new URL(api.base).hostname.replace(/^\[|\]$/g, ""), hostOf(a.url), hostOf(a.tailnet)) : undefined;
  } catch {
    return undefined; // an address the server reports that is no URL
  }
}

/** ↑↓ choose; "revoke" and "revokeOthers" are for the caller to confirm and send. */
export function devicesKey(s: DevicesState, k: string): "back" | "revoke" | "revokeOthers" | "reload" | "pair" | "copy" | null {
  const last = Math.max(0, s.devices.length - 1);
  if (s.pair) {
    // A device that paired is on the list once the code is closed, so closing reads it again.
    if (k === "q" || k === "esc") return (s.pair = undefined), "reload";
    return k === "p" ? "pair" : k === "y" ? "copy" : null;
  }
  if (k === "p") return "pair";
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  if (k === "x") return s.devices.length ? "revoke" : null; // not Enter: signing a device out is never the key that opens things
  if (k === "X") return s.devices.some((d) => !d.current) ? "revokeOthers" : null;
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  return null;
}

/** The question the phone asks before it signs a device out. */
export const revokeQuestion = (d: DeviceItem): string => `Revoke ${d.name}? ${d.current ? "That is this client: it is signed out." : "It is signed out."} (y/n)`;

export function revokeOthersQuestion(devices: DeviceItem[]): string {
  const n = devices.filter((d) => !d.current).length;
  return `Revoke ${n === 1 ? "the other device" : `the other ${n} devices`}? ${n === 1 ? "It is" : "They are"} signed out. (y/n)`;
}

/** Signs one device out, or every one but this client's; the list as the server now has it. */
export async function revoke(api: Api, d: DeviceItem | null): Promise<DeviceItem[]> {
  await api.del(d ? `${DEVICES_PATH}/${d.id}` : DEVICES_PATH);
  return (await api.get<{ devices: DeviceItem[] }>(DEVICES_PATH)).devices;
}

/** Keeps the cursor on a row after the list changed under it. */
export function setDevices(s: DevicesState, devices: DeviceItem[]): void {
  s.devices = devices;
  s.sel = Math.min(s.sel, Math.max(0, devices.length - 1));
}

export function deviceLines(s: DevicesState, rows: number, w: number, now = Date.now(), panes: readonly Pane[] = []): string[] {
  if (s.pair) return pairLines(s.pair, rows, w, now);
  const strips = busyStrips(panes, w);
  const via = s.via ? [`  ${t.accent(`Connection: ${s.via.label}`)}  ${t.muted(s.via.host)}`, ...(s.via.hint ? wrap(s.via.hint, w - 2).map((l) => `  ${t.muted(l)}`) : [])] : [];
  const head = [...via, `  ${t.accent("Paired devices")}  ${t.muted(String(s.devices.length))}`];
  if (!s.devices.length) return [...head, t.muted("  No paired devices yet. This client signed in with the access token."), ...strips];
  const room = Math.max(1, Math.floor((rows - head.length - strips.length) / 2));
  const first = windowStart(s.sel, s.devices.length, room * 2, 2);
  const body = s.devices.slice(first, first + room).flatMap((d, n) => {
    const on = first + n === s.sel;
    return [
      selectRow(`${t.fg(d.name)}${d.current ? `  ${t.cyan("this client")}` : ""}`, on, w),
      selectRow(`  ${t.muted(`Paired ${agoLabel(d.createdAt, now)} · last seen ${agoLabel(d.lastSeen, now)}`)}`, on, w),
    ];
  });
  return [...head, ...body, ...strips];
}

export const devicesHint = (s: DevicesState): string =>
  s.pair ? pairHint : `↑↓ choose · x revoke${s.devices.filter((d) => !d.current).length > 1 ? " · X revoke the others" : ""} · p pair a device · r read again · q back`;
