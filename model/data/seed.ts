// The gold set, written by hand and never used for training: the cases the model is judged on. Each one is something the
// person would really say, with the one decision that is right for it.

import type { Decision, Scene } from "../steward/decision.ts";
import type { Case } from "./case.ts";

const pane = (id: string, project: string, agent: "omp" | "claude" | "agy", status: "idle" | "working" | "attention", prompt: string) => ({ id, project, agent, status, prompt });

const A: Scene = {
  panes: [pane("%1", "em-pi", "omp", "attention", "add a Console to the text client"), pane("%2", "atlas", "claude", "working", "fix the checkout total"), pane("%3", "nimbus", "omp", "idle", "review the last commit")],
  projects: ["em-pi", "atlas", "nimbus", "orchid", "harbor"],
  docs: ["Routines", "Phone dashboard", "Steward model"],
};
const B: Scene = { ...A, panes: [pane("%1", "em-pi", "omp", "attention", "which file?"), pane("%2", "atlas", "claude", "attention", "run the migration?"), pane("%3", "nimbus", "omp", "idle", "")] };
const C: Scene = { ...A, panes: [pane("%7", "orchid", "agy", "idle", "summarise the README")] };

const row = (message: string, expect: Decision, scene: Scene = A): Case => ({ id: `seed-${message.slice(0, 24).replace(/\W+/g, "-")}`, message, scene, expect, source: "seed" });
const fwd = (p: string, skip: number, skill: string | null = null): Decision => ({ do: "forward", pane: p, skill, skip });
const start = (project: string, skip: number, agent: "omp" | "claude" | "agy" = "omp", skill: string | null = null): Decision => ({ do: "start", project, agent, skill, skip });
const call = (tool: string, args: Record<string, string> = {}): Decision => ({ do: "call", tool, args });

export const SEED: Case[] = [
  row("tell nimbus to run the tests", fwd("%3", 3)),
  row("bảo nimbus chạy lại test", fwd("%3", 2)),
  row("ask the atlas agent to rebase on main", fwd("%2", 5)),
  row("yes go ahead", fwd("%1", 0)),
  row("không, đừng làm vậy", fwd("%1", 0)),
  row("yes", fwd("%7", 0), C),
  row("yes do it", { do: "ask", why: "which_pane" }, B),
  row("commit and push", { do: "ask", why: "which_pane" }),
  row("tell orchid to fix the login bug", start("orchid", 3, "omp", "sdd-fix")),
  row("open harbor and run the tests", start("harbor", 3)),
  row("start claude in orchid and review the last commit", start("orchid", 5, "claude", "sdd-review")),
  row("draw an architecture diagram of atlas", fwd("%2", 0, "archify")),
  row("scan nimbus for security problems", fwd("%3", 0, "sdd-security-scan")),
  row("write a spec for the export feature in nimbus", fwd("%3", 0, "sdd-specify")),
  row("what are my panes doing", call("GET /api/panes")),
  row("show me today's monitor", call("GET /api/monitor")),
  row("how much quota is left", call("GET /api/quota")),
  row("list the routines", call("GET /api/routines")),
  row("pause the nightly routine", call("em routine pause", { name: "nightly" })),
  row("restart the em server", call("em restart")),
  row("show the em-pi tasks", call("GET /api/em/tasks", { project: "em-pi" })),
  row("open the routines doc", { do: "show", doc: "Routines" }),
  row("where is the steward model written down", { do: "show", doc: "Steward model" }),
  row("asdf qwer zxcv", { do: "ask", why: "not_understood" }),
  row("tell nimbus", { do: "ask", why: "what_to_do" }),
  row("make it better", { do: "ask", why: "which_pane" }),
];
