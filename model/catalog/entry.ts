// One thing the steward model can pick: an em-pi route, an `em` command or a skill. The model sees name, description and
// argument names only; how a call is carried out stays in the code that already does it.

export type Kind = "api" | "cli" | "skill";
export type Method = "GET" | "POST" | "PUT" | "DELETE";

export interface Arg {
  name: string;
  optional: boolean;
}

export interface Entry {
  /** Unique and stable: "POST /api/panes/:id/answer", "em security-scan", "skill archify". */
  id: string;
  kind: Kind;
  desc: string;
  args: Arg[];
  /** "confirm" means the policy layer asks the person before it runs, whatever the model says. */
  danger: "safe" | "confirm";
  /** Where it was read from, for the person who has to fix a wrong entry. */
  source: string;
}

export const MAX_DESC = 300;

// Commands that only read, or write a report under .em-sdd. Everything else in `em` can change the project or the machine,
// so a command that is new or unlisted is asked about until someone vouches for it here.
const SAFE_CLI = new Set(["validate", "trace-audit", "next-slug", "release-notes", "skills-help", "lint", "security-scan", "inventory", "template"]);

export function dangerOf(kind: Kind, method: Method | null, command: string): Entry["danger"] {
  if (kind === "skill") return "safe";
  if (kind === "api") return method === "GET" ? "safe" : "confirm";
  return SAFE_CLI.has(command) ? "safe" : "confirm";
}

export const tidy = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, MAX_DESC).trim();
