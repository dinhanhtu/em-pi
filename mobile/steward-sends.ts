// What the desk steward may propose to pass on to an agent. The model writes one `SEND <pane number>: <message>` line per
// agent; nothing is typed until the person taps Send, so a line the model got from a pane's own text does no harm.

import { MAX_LINE_CHARS } from "./agents.ts";

export interface Send {
  paneId: string;
  name: string;
  text: string;
}

// Models often put the line after a sentence rather than on its own line, so it may start anywhere and runs to the end of its line.
const LINE = /[ \t]*\bSEND[ \t]+(\d{1,3})[ \t]*:[ \t]*(.+?)[ \t]*$/gim;
const MAX_SENDS = 4;

/**
 * The answer without its SEND lines, and the messages they propose. Only panes in `named` may get one: those the person's
 * own words name, so a model that wanders (or a pane's text that tells it to) cannot aim a message at another agent.
 */
// Panes of one project share a name, and a model that writes a line for each (worded a little differently each time) would show the same card three times: the first, which the desk lists by need, gets it.
export function takeSends(raw: string, panes: { paneId: string; name: string }[], named: ReadonlySet<string>): { text: string; sends: Send[] } {
  const sends: Send[] = [];
  for (const m of raw.matchAll(LINE)) {
    const pane = panes[Number(m[1]) - 1];
    const text = m[2]!.slice(0, MAX_LINE_CHARS);
    if (pane && named.has(pane.paneId) && !sends.some((s) => s.name === pane.name) && sends.length < MAX_SENDS) sends.push({ paneId: pane.paneId, name: pane.name, text });
  }
  return { text: raw.replace(LINE, "").trim(), sends };
}
