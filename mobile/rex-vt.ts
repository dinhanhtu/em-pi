// `rex capture --format=vt` is the only format that keeps colour, but it is a terminal stream: rows end in CRLF and
// file paths come wrapped in OSC 8 hyperlinks. The phone's reader (web/src/ansi.ts) knows SGR colour and nothing else,
// so what it cannot draw is cut and the colour stays, which is what tmux's capture-pane -e gives it.

const OSC = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const SGR = /\x1b\[[0-9;:]*m/g;

export function vtToSgr(vt: string): string {
  return vt.replace(OSC, "").replace(/\r/g, "");
}

/** Whether a row shows nothing: spaces and colour resets only. */
export const blankRow = (row: string): boolean => row.replace(SGR, "").trim() === "";
