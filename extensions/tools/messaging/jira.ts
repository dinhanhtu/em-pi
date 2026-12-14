import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "../utils.ts";
import { run, withTmpFile } from "./shared.ts";

export function registerJiraTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "jira_list",
    label: "Jira List",
    description: "List my open Jira issues, or search by text/JQL.",
    promptSnippet: "jira_list(query?)",
    promptGuidelines: [
      "No query = my open issues.",
      "query can be plain text (searches summary) or a JQL expression.",
    ],
    parameters: Type.Object({
      query: Type.Optional(Type.String({ description: "Search text or JQL expression" })),
    }),
    execute: async (_id, params, signal) => {
      const args = params.query ? ["--search", params.query] : ["--list"];
      const { ok, out } = run("jira", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "jira_view",
    label: "Jira View",
    description: "View full details of a Jira ticket (summary, description, comments, status).",
    promptSnippet: "jira_view(ticket)",
    promptGuidelines: ["ticket is the issue key e.g. 'PKF-123'."],
    parameters: Type.Object({
      ticket: Type.String({ description: "Jira issue key e.g. PKF-123" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = run("jira", ["--view", params.ticket], 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "jira_comment",
    label: "Jira Comment",
    description: "Add a comment to a Jira ticket.",
    promptSnippet: "jira_comment(ticket, comment)",
    promptGuidelines: ["Supports multiline comments."],
    parameters: Type.Object({
      ticket: Type.String({ description: "Jira issue key e.g. PKF-123" }),
      comment: Type.String({ description: "Comment text to add" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = withTmpFile(params.comment, (p) =>
        run("jira", ["--comment", params.ticket, "--file", p], 20_000, signal)
      );
      return text(ok ? `✓ Comment added to ${params.ticket}.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "jira_transition",
    label: "Jira Transition",
    description: "Transition a Jira ticket to a new status (e.g. In Progress, Done).",
    promptSnippet: "jira_transition(ticket, status)",
    promptGuidelines: [
      "status is the transition name — use jira_transitions(ticket) to list valid names.",
      "Common values: 'In Progress', 'Done', 'In Review', 'Backlog'.",
    ],
    parameters: Type.Object({
      ticket: Type.String({ description: "Jira issue key" }),
      status: Type.String({ description: "Transition name e.g. 'In Progress'" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = run(
        "jira", ["--transition", params.ticket, params.status], 20_000, signal
      );
      return text(ok ? `✓ ${params.ticket} → ${params.status}.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "jira_transitions",
    label: "Jira List Transitions",
    description: "List available transitions (statuses) for a Jira ticket.",
    promptSnippet: "jira_transitions(ticket)",
    promptGuidelines: ["Call before jira_transition to find valid status names."],
    parameters: Type.Object({
      ticket: Type.String({ description: "Jira issue key" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = run("jira", ["--transitions", params.ticket], 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}
