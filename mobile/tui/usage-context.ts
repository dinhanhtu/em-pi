// What the usage log may say about a key press in the text client: which screen it was on, and whether the key was text.
// A letter is a command on most screens and a typed character in a box; only the first kind is ever named.

import type { Tab } from "./views.ts";
import type { Mode } from "./app.ts";

export interface Where {
  screen: string;
  /** The next key is a character going into a box (a filter, a message, a name, an answer), or is forwarded to an agent. */
  typing: boolean;
}

export function where(s: { mode: Mode; tab: Tab; renaming: unknown; bulkModel: unknown; filtering: boolean }): Where {
  const m = s.mode;
  switch (m.k) {
    case "list":
      return { screen: s.tab, typing: s.renaming !== null || s.bulkModel !== null || s.filtering };
    case "pane":
      return { screen: "pane", typing: !!m.later || !!m.keys || !!m.model || !!m.attach || !!m.snipNew || !!m.open?.agent || m.typing !== null || !!m.find?.typing || (m.ask?.typing ?? null) !== null };
    case "read":
      return { screen: "transcript", typing: m.typing != null };
    case "gate":
      return { screen: "question", typing: m.form.gate.input === "text" };
    case "route":
      return { screen: "route", typing: m.typed !== null };
    case "projects":
      return { screen: "projects", typing: true }; // every character filters the folders
    case "search":
      return { screen: "search", typing: true }; // every character goes into the search words
    case "gitlog":
      return { screen: "gitlog", typing: m.typing !== null };
    case "git":
      return { screen: "git", typing: !!m.filtering || m.msg !== undefined };
    default:
      return { screen: m.k, typing: false };
  }
}

/** Walking a list or deleting text is not a sign that a key did nothing, however fast it is repeated; Backspace also edits boxes the log does not see into (a task note, an explorer search). */
export const REPEATS = new Set(["up", "down", "left", "right", "j", "k", "pgup", "pgdn", "home", "end", "tab", "shift-tab", "backspace"]);

/** A key's name for the log: a named key or one printable character, else null (a sequence the terminal sent that is not a key). */
export const keyName = (k: string): string | null => (/^[a-z]+(-[a-z]+)?$/.test(k) && k.length > 1) || ([...k].length === 1 && k > " " && k !== "\x7f") ? k : null;
