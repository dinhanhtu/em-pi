import type { Entry } from "../catalog/entry.ts";
import type { World } from "../steward/decision.ts";

const e = (id: string, kind: Entry["kind"], desc: string, danger: Entry["danger"], args: Entry["args"] = []): Entry => ({ id, kind, desc, args, danger, source: "test" });

export const CATALOG: Entry[] = [
  e("GET /api/panes", "api", "lists every agent pane with its project and status", "safe"),
  e("GET /api/panes/:id/account", "api", "the account an agent pane is using and what is left on it", "safe"),
  e("POST /api/panes/:id/send", "api", "types a line into a pane", "confirm", [{ name: "text", optional: false }]),
  e("em security-scan", "cli", "regex SAST and secret scan of a path", "safe", [{ name: "path", optional: true }]),
  e("em restart", "cli", "stop and restart the workspace server", "confirm"),
  e("skill archify", "skill", "draw architecture and flow diagrams", "safe"),
  e("skill sdd-fix", "skill", "diagnose and fix a bug", "safe"),
];

export const WORLD: World = {
  catalog: CATALOG,
  panes: [
    { id: "%1", project: "em-pi", agent: "omp", status: "attention", prompt: "add a console", screen: "Allow bash? (y/n)" },
    { id: "%2", project: "atlas", agent: "claude", status: "working", prompt: "fix the total" },
    { id: "%3", project: "nimbus", agent: "agy", status: "idle", prompt: "" },
  ],
  projects: ["em-pi", "atlas", "nimbus", "orchid"],
  docs: ["Routines"],
};
