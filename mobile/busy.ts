// Whether a pane's output is still changing: shared by the pane list and the pane view, so both agree.
// The first look at a pane says nothing yet, so it never counts as busy; a change after that does, for 4 s.

export const BUSY_MS = 4000;

function hashText(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h.toString(36);
}

export class OutputWatch {
  private readonly seen = new Map<string, { hash: string; changed: number; moved: boolean }>();

  /** Records what is on screen now. `lastChange` is when it last differed (the first look counts as a change). */
  note(id: string, text: string, now: number): { busy: boolean; lastChange: number } {
    const hash = hashText(text);
    let e = this.seen.get(id);
    if (!e) this.seen.set(id, (e = { hash, changed: now, moved: false }));
    else if (e.hash !== hash) Object.assign(e, { hash, changed: now, moved: true });
    return { busy: e.moved && now - e.changed < BUSY_MS, lastChange: e.changed };
  }

  /** Drops what was seen of a pane. tmux reuses pane ids, so an id's old screen must not make a new pane look busy. */
  forget(id: string): void {
    this.seen.delete(id);
  }

  /** When the output was last seen to change; null until it has changed since the first look (that look says nothing). */
  changedAt(id: string): number | null {
    const e = this.seen.get(id);
    return e?.moved ? e.changed : null;
  }
}

export const outputWatch = new OutputWatch();
