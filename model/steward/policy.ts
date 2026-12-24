// The last word before anything runs. The model proposes; this decides whether the proposal goes, waits for the person, or
// is dropped, and it does so from the catalog and the panes' real status, never from what the model said about them.

import type { Decision, World } from "./decision.ts";

export type Verdict = { kind: "run" } | { kind: "confirm"; reason: string } | { kind: "refuse"; reason: string };

export function gate(d: Decision, w: World): Verdict {
  switch (d.do) {
    case "forward": {
      const pane = w.panes.find((p) => p.id === d.pane);
      if (!pane) return { kind: "refuse", reason: "that pane is gone" };
      // Typed into a working agent the words land in the middle of its turn; into one that is asking, they answer it.
      if (pane.status === "working") return { kind: "confirm", reason: `${pane.project} is working: this would interrupt it` };
      if (pane.status === "attention") return { kind: "confirm", reason: `${pane.project} is asking you something: this would answer it` };
      return { kind: "run" };
    }
    case "call": {
      const tool = w.catalog.find((e) => e.id === d.tool);
      if (!tool) return { kind: "refuse", reason: "not a known tool" };
      return tool.danger === "confirm" ? { kind: "confirm", reason: `${tool.id} changes something` } : { kind: "run" };
    }
    case "start":
      return w.projects.includes(d.project) ? { kind: "run" } : { kind: "refuse", reason: "not a project folder" };
    case "show":
    case "ask":
      return { kind: "run" };
  }
}
