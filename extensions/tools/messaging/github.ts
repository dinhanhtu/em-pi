import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "../utils.ts";
import { run } from "./shared.ts";

export function registerGhTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "gh_pr_list",
    label: "GitHub PR List",
    description: "List open pull requests for the current repo.",
    promptSnippet: "gh_pr_list(state?)",
    promptGuidelines: ["state: 'open' (default), 'closed', 'merged', 'all'."],
    parameters: Type.Object({
      state: Type.Optional(Type.String({ description: "PR state: open|closed|merged|all (default: open)" })),
      limit: Type.Optional(Type.Number({ description: "Max results (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["pr", "list", "--state", params.state ?? "open", "--limit", String(params.limit ?? 20)];
      const { ok, out } = run("gh", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "gh_pr_view",
    label: "GitHub PR View",
    description: "View details of a pull request (title, body, reviews, checks).",
    promptSnippet: "gh_pr_view(pr_number)",
    promptGuidelines: [],
    parameters: Type.Object({
      pr_number: Type.Union([Type.String(), Type.Number()], { description: "PR number or branch name" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = run("gh", ["pr", "view", String(params.pr_number)], 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "gh_issue_list",
    label: "GitHub Issue List",
    description: "List GitHub issues for the current repo.",
    promptSnippet: "gh_issue_list(state?, label?)",
    promptGuidelines: ["state: 'open' (default) or 'closed'."],
    parameters: Type.Object({
      state: Type.Optional(Type.String({ description: "Issue state: open|closed|all (default: open)" })),
      label: Type.Optional(Type.String({ description: "Filter by label" })),
      limit: Type.Optional(Type.Number({ description: "Max results (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["issue", "list", "--state", params.state ?? "open", "--limit", String(params.limit ?? 20)];
      if (params.label) args.push("--label", params.label);
      const { ok, out } = run("gh", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "gh_run_list",
    label: "GitHub Actions Run List",
    description: "List recent GitHub Actions workflow runs.",
    promptSnippet: "gh_run_list(workflow?, limit?)",
    promptGuidelines: ["workflow filters by workflow name or file."],
    parameters: Type.Object({
      workflow: Type.Optional(Type.String({ description: "Workflow name or .yml file to filter" })),
      limit: Type.Optional(Type.Number({ description: "Max results (default 10)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["run", "list", "--limit", String(params.limit ?? 10)];
      if (params.workflow) args.push("--workflow", params.workflow);
      const { ok, out } = run("gh", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}
