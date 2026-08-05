import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { emGet, emPatch, text } from "./utils.ts";

export function registerSddTaskTools(pi: ExtensionAPI) {
  // ── em: list_tasks ───────────────────────────────────────────────────────────
  pi.registerTool({
    name: "list_tasks",
    label: "List Tasks",
    description:
      "List SDD tasks from the em task board (lifecycle.db). Returns todo tasks by default. Use slug to filter to a feature.",
    promptSnippet: "list_tasks(slug?, status?)",
    promptGuidelines: [
      "Use list_tasks to get todo tasks before implementing a feature.",
      "Pass status='all' to see every task regardless of state.",
      "Returns JSON array with task_id, description, status, phase, story, and token estimates.",
    ],
    parameters: Type.Object({
      slug: Type.Optional(Type.String({ description: "Feature slug to filter by (e.g. '045-my-feature')" })),
      status: Type.Optional(Type.String({ description: "Status filter: todo (default), done, in-progress, failed, blocked, all" })),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const args = ["tasks", "--root", cwd, "--json"];
      if (params.slug) args.push("--feature", params.slug);
      if (params.status) args.push("--status", params.status);
      const r = spawnSync("em", args, { encoding: "utf-8", timeout: 10000, signal });
      if (r.error) return text(`Error running em tasks: ${r.error.message}`);
      if (r.status !== 0) return text(`em tasks error:\n${(r.stderr ?? "").trim() || r.stdout}`);
      const out = (r.stdout ?? "").trim();
      return text(out || "[]");
    },
  });

  // ── em: get_task ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "get_task",
    label: "Get Task",
    description: "Get a single SDD task by its full task_id (e.g. '045-my-feature-TASK001').",
    promptSnippet: "get_task(task_id)",
    promptGuidelines: ["Use get_task to inspect a specific task before updating it."],
    parameters: Type.Object({
      task_id: Type.String({ description: "Full task ID, e.g. '045-my-feature-TASK001'" }),
    }),
    execute: async (_id, params, signal) => {
      const cwd = process.cwd();
      const res = emGet(cwd, `/sdd-tasks/${encodeURIComponent(params.task_id)}`);
      if (!res.ok) return text(`get_task failed (${res.status}): ${res.body}`);
      return text(res.body);
    },
  });

  // ── em: update_task ───────────────────────────────────────────────────────
  pi.registerTool({
    name: "update_task",
    label: "Update Task",
    description:
      "Update a task's status, time, tokens, or notes in the em task board. Use to mark tasks in-progress or done.",
    promptSnippet: "update_task(task_id, status?, notes?, total_tokens?, time_spent_mins?)",
    promptGuidelines: [
      "Call update_task with status='in-progress' when starting a task.",
      "Call update_task with status='done' when a task is complete.",
      "Pass total_tokens and time_spent_mins when marking done for accurate tracking.",
      "implementer_type must be 'claude', 'agy', or 'human'.",
    ],
    parameters: Type.Object({
      task_id: Type.String({ description: "Full task ID, e.g. '045-my-feature-TASK001'" }),
      status: Type.Optional(Type.String({ description: "New status: todo, in-progress, done, failed, blocked" })),
      notes: Type.Optional(Type.String({ description: "Progress notes or failure context" })),
      total_tokens: Type.Optional(Type.Number({ description: "Total tokens used for this task" })),
      time_spent_mins: Type.Optional(Type.Number({ description: "Time spent in minutes" })),
      implementer_type: Type.Optional(Type.String({ description: "Who implemented: claude, agy, or human" })),
      implementer_model: Type.Optional(Type.String({ description: "Model used, e.g. 'claude-sonnet-4-6'" })),
    }),
    execute: async (_id, params, _signal) => {
      const cwd = process.cwd();
      const body: Record<string, unknown> = {};
      if (params.status !== undefined) body.status = params.status;
      if (params.notes !== undefined) body.notes = params.notes;
      if (params.total_tokens !== undefined) body.total_tokens = params.total_tokens;
      if (params.time_spent_mins !== undefined) body.time_spent_mins = params.time_spent_mins;
      if (params.implementer_type !== undefined) body.implementer_type = params.implementer_type;
      if (params.implementer_model !== undefined) body.implementer_model = params.implementer_model;
      const res = emPatch(cwd, `/sdd-tasks/${encodeURIComponent(params.task_id)}`, body);
      if (!res.ok) return text(`update_task failed (${res.status}): ${res.body}`);
      return text(`Task ${params.task_id} updated.`);
    },
  });

  // ── em: list_features ─────────────────────────────────────────────────────
  pi.registerTool({
    name: "list_features",
    label: "List Features",
    description: "List all features from the em project backlog (features.json).",
    promptSnippet: "list_features()",
    promptGuidelines: ["Use list_features to see all planned, in-progress, and done features."],
    parameters: Type.Object({}),
    execute: async (_id, _params, _signal) => {
      const cwd = process.cwd();
      const res = emGet(cwd, "/features");
      if (!res.ok) return text(`list_features failed (${res.status}): ${res.body}`);
      return text(res.body);
    },
  });
}
