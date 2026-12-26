// The phone's "Console (2)" chip on an open pane: commands that ran 10 seconds or more in the pane's project and have not been read
// yet (GET /api/panes/:id/console/badge, a tmux pane and a rex `rx:` block alike). Reading the Console (`~`) clears the count.

import type { Api } from "./api.ts";

/** The phone polls the count this often; the pane itself is read faster, so the count is kept between reads. */
export const BADGE_EVERY_MS = 5000;

export type ConsoleBadge = { pending: number; at: number };

/** The count now, or the one kept while it is fresh. A failed read keeps the old count: the screen itself is still shown. */
export async function readConsoleBadge(api: Api, paneId: string, prev?: ConsoleBadge, now = Date.now()): Promise<ConsoleBadge> {
  if (prev && now - prev.at < BADGE_EVERY_MS) return prev;
  const r = await api.get<{ pending: number }>(`/api/panes/${encodeURIComponent(paneId)}/console/badge`).catch(() => null);
  return { pending: r?.pending ?? prev?.pending ?? 0, at: now };
}

export const badgeNote = (b: ConsoleBadge | undefined): string => (b && b.pending > 0 ? `${b.pending} finished command${b.pending > 1 ? "s" : ""} · ~ reads` : "");
