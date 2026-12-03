// em task list via the CLI: the em HTTP server is not always running, the
// CLI always reads the same lifecycle.db.

import { homedir } from "node:os";
import { join } from "node:path";

export interface EmTask {
  task_id: string;
  feature_slug: string;
  description: string;
  status: string;
  phase: string | null;
}

export const STATUSES = ["todo", "in-progress", "done", "blocked", "failed", "all"] as const;

// The CLI prints tracing log lines before the JSON array; the array is the
// first line that starts with `[`.
export function parseTasks(stdout: string): EmTask[] {
  const at = stdout.search(/^\[/m);
  if (at < 0) throw new Error("em printed no JSON task list");
  const rows = JSON.parse(stdout.slice(at)) as unknown;
  if (!Array.isArray(rows)) throw new Error("em task list is not an array");
  return rows.map((r: Record<string, unknown>) => ({
    task_id: String(r.task_id ?? ""),
    feature_slug: String(r.feature_slug ?? ""),
    description: String(r.description ?? ""),
    status: String(r.status ?? ""),
    phase: r.phase == null ? null : String(r.phase),
  }));
}

export async function listEmTasks(status: string, env: Record<string, string | undefined> = process.env): Promise<EmTask[]> {
  if (!(STATUSES as readonly string[]).includes(status)) throw new Error(`Unknown status: ${status}`);
  const root = env.EM_PROJECT_ROOT ?? join(homedir(), "Develop", "em");
  const proc = Bun.spawn([env.EM_BIN ?? "em", "tasks", "--json", "--status", status, "--root", root], {
    stdout: "pipe",
    stderr: "pipe",
    timeout: 15_000,
  });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`em tasks exited ${code}: ${(err || out).trim().split("\n").pop()}`);
  return parseTasks(out);
}
