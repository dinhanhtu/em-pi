// Pairing another device from the text client: a one-time code as a QR in the terminal and as a link to copy, the same code the
// phone's "Pair a device" makes. The code carries its own sign-in, so it is never shown outside this screen and never written down.

import { renderUnicodeCompact } from "uqr";
import type { Api } from "./api.ts";
import { bg, fg, t } from "./theme.ts";

export const PAIR_PATH = "/api/pair";

export interface PairCode {
  url: string;
  /** When the server stops taking the code, in ms. */
  until: number;
  /** The code drawn as terminal rows, every one the same width. */
  qr: string[];
}

export async function makePair(api: Api, now = Date.now()): Promise<PairCode> {
  const r = await api.post<{ url: string; expiresIn: number }>(PAIR_PATH, {});
  // White on black whatever the terminal's own colours are: a scanner reads dark modules on a light ground, not the reverse.
  const qr = renderUnicodeCompact(r.url, { border: 1 }).split("\n").map((row) => bg("#000000", fg("#ffffff", row)));
  return { url: r.url, until: now + r.expiresIn * 1000, qr };
}

export function pairLines(p: PairCode, rows: number, w: number, now = Date.now()): string[] {
  const left = Math.round((p.until - now) / 1000);
  const state = left > 0 ? `one use · expires in ${left >= 60 ? `${Math.ceil(left / 60)} min` : `${left} s`}` : "expired · p makes a new one";
  const head = [`  ${t.accent("Pair a device")}  ${t.muted(state)}`];
  const qrWidth = Array.from(p.qr[0]?.replace(/\x1b\[[0-9;]*m/g, "") ?? "").length;
  // The link is the first thing to go when the rows run short: y still copies it.
  const fits = rows >= head.length + p.qr.length && w >= qrWidth + 2;
  const body = left <= 0 ? [] : fits ? p.qr.map((row) => `  ${row}`) : [t.muted("  The terminal is too small for the QR code: y copies the link.")];
  return [...head, ...body, `  ${t.muted(p.url)}`].slice(0, Math.max(1, rows));
}

export const pairHint = "y copy the link · p a new code · q back to the devices";
