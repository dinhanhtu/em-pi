import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { writeFileSync, unlinkSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { Type } from "typebox";
import { text } from "./utils.ts";

// ── helpers ───────────────────────────────────────────────────────────────────

function run(cmd: string, args: string[], timeoutMs = 30_000, signal?: AbortSignal) {
  const r = spawnSync(cmd, args, { encoding: "utf-8", timeout: timeoutMs, signal });
  if (r.error) return { ok: false, out: `Error: ${r.error.message}` };
  const out = [(r.stdout ?? "").trim(), (r.stderr ?? "").trim()].filter(Boolean).join("\n");
  return { ok: r.status === 0, out: out || "(no output)" };
}

/** Write text to a tmp file, run callback with its path, delete the file. */
function withTmpFile(content: string, cb: (path: string) => { ok: boolean; out: string }) {
  const p = join(tmpdir(), `em-msg-${Date.now()}.txt`);
  writeFileSync(p, content, "utf-8");
  try { return cb(p); } finally { try { unlinkSync(p); } catch { /* ignore */ } }
}

// ── WhatsApp ──────────────────────────────────────────────────────────────────

function registerWaTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "wa_send",
    label: "WhatsApp Send",
    description:
      "Send a WhatsApp message to a group (partial name match) or a DM (phone number). " +
      "Session persists in ~/.config/whatsapp-web/session — run wa --setup if expired.",
    promptSnippet: "wa_send(group, message) | wa_send(dm, message)",
    promptGuidelines: [
      "Use group for group chats (partial name match, case-insensitive).",
      "Use dm with full international phone number e.g. '6591234567' (no +).",
      "Provide exactly one of group or dm.",
      "For long multiline messages pass the full text in message — newlines are preserved.",
    ],
    parameters: Type.Object({
      group: Type.Optional(Type.String({ description: "Partial group name to match" })),
      dm: Type.Optional(Type.String({ description: "Phone number for 1:1 DM (digits only, with country code)" })),
      message: Type.String({ description: "Message text to send" }),
    }),
    execute: async (_id, params, signal) => {
      if (!params.group && !params.dm) return text("Provide either group or dm.");
      const target = params.group
        ? ["--group", params.group]
        : ["--dm", params.dm!];
      const { ok, out } = withTmpFile(params.message, (p) =>
        run("wa", [...target, "--file", p], 30_000, signal)
      );
      return text(ok ? `✓ Sent.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "wa_read",
    label: "WhatsApp Read",
    description: "Read recent messages from a WhatsApp group.",
    promptSnippet: "wa_read(group, limit?)",
    promptGuidelines: ["limit defaults to 20 messages."],
    parameters: Type.Object({
      group: Type.String({ description: "Partial group name to match" }),
      limit: Type.Optional(Type.Number({ description: "Number of recent messages (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const n = String(params.limit ?? 20);
      const { ok, out } = run("wa", ["--group", params.group, "--read", n], 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "wa_list_groups",
    label: "WhatsApp List Groups",
    description: "List all WhatsApp groups the account belongs to.",
    promptSnippet: "wa_list_groups()",
    promptGuidelines: ["Use to find the exact group name before wa_send."],
    parameters: Type.Object({}),
    execute: async (_id, _params, signal) => {
      const { ok, out } = run("wa", ["--list-groups"], 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}

// ── Microsoft Teams ───────────────────────────────────────────────────────────

function registerTeamsTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "teams_send",
    label: "Teams Send",
    description:
      "Send a message to a Microsoft Teams channel or 1:1 DM. " +
      "Uses MSAL token from ~/.config/ms-token.json — run teams --setup if expired.",
    promptSnippet: "teams_send(team, channel, message) | teams_send(dm, message)",
    promptGuidelines: [
      "For channels: provide both team and channel (partial match).",
      "For DMs: provide dm with the person's display name.",
      "Omit team/channel when sending a DM.",
    ],
    parameters: Type.Object({
      team: Type.Optional(Type.String({ description: "Team name (partial match)" })),
      channel: Type.Optional(Type.String({ description: "Channel name (partial match)" })),
      dm: Type.Optional(Type.String({ description: "Display name for 1:1 DM" })),
      message: Type.String({ description: "Message text" }),
    }),
    execute: async (_id, params, signal) => {
      if (!params.dm && (!params.team || !params.channel)) {
        return text("Provide either dm, or both team + channel.");
      }
      const target = params.dm
        ? ["--dm", params.dm]
        : ["--team", params.team!, "--channel", params.channel!];
      const { ok, out } = withTmpFile(params.message, (p) =>
        run("teams", ["--send", ...target, "--file", p], 30_000, signal)
      );
      return text(ok ? `✓ Sent.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_read",
    label: "Teams Read",
    description: "Read recent messages from a Teams channel or DM.",
    promptSnippet: "teams_read(team, channel, limit?) | teams_read(dm, limit?)",
    promptGuidelines: ["limit defaults to 20."],
    parameters: Type.Object({
      team: Type.Optional(Type.String({ description: "Team name (partial match)" })),
      channel: Type.Optional(Type.String({ description: "Channel name (partial match)" })),
      dm: Type.Optional(Type.String({ description: "Display name for 1:1 DM" })),
      limit: Type.Optional(Type.Number({ description: "Number of recent messages (default 20)" })),
    }),
    execute: async (_id, params, signal) => {
      const target = params.dm
        ? ["--dm", params.dm]
        : ["--team", params.team ?? "", "--channel", params.channel ?? ""];
      const args = ["--read", ...target, "--limit", String(params.limit ?? 20)];
      const { ok, out } = run("teams", args, 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_reply",
    label: "Teams Reply",
    description: "Reply to a specific Teams message thread.",
    promptSnippet: "teams_reply(team, channel, thread, message)",
    promptGuidelines: ["thread is the message ID returned by teams_read or teams_send."],
    parameters: Type.Object({
      team: Type.String({ description: "Team name (partial match)" }),
      channel: Type.String({ description: "Channel name (partial match)" }),
      thread: Type.String({ description: "Message ID to reply to" }),
      message: Type.String({ description: "Reply text" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = withTmpFile(params.message, (p) =>
        run(
          "teams",
          ["--reply", "--team", params.team, "--channel", params.channel,
           "--thread", params.thread, "--file", p],
          30_000, signal
        )
      );
      return text(ok ? `✓ Replied.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "teams_list",
    label: "Teams List",
    description: "List Teams teams or channels (for finding exact names).",
    promptSnippet: "teams_list(type?) — 'teams' or 'channels'",
    promptGuidelines: [
      "type='teams' lists all teams. type='channels' requires team to be set.",
      "Defaults to listing teams.",
    ],
    parameters: Type.Object({
      type: Type.Optional(Type.Union([Type.Literal("teams"), Type.Literal("channels")])),
      team: Type.Optional(Type.String({ description: "Team name when listing channels" })),
    }),
    execute: async (_id, params, signal) => {
      const args = params.type === "channels" && params.team
        ? ["--list-channels", "--team", params.team]
        : ["--list-teams"];
      const { ok, out } = run("teams", args, 30_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });
}

// ── Jira ──────────────────────────────────────────────────────────────────────

function registerJiraTools(pi: ExtensionAPI) {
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

// ── Confluence ────────────────────────────────────────────────────────────────

function registerConfluenceTools(pi: ExtensionAPI) {
  pi.registerTool({
    name: "conf_search",
    label: "Confluence Search",
    description: "Search Confluence pages by text. Returns page titles, IDs and spaces.",
    promptSnippet: "conf_search(query, space?)",
    promptGuidelines: [
      "space is the space key e.g. 'KOUFU' or 'VNV'. Omit to search all spaces.",
      "Returns page IDs — use conf_view to read content.",
    ],
    parameters: Type.Object({
      query: Type.String({ description: "Search text" }),
      space: Type.Optional(Type.String({ description: "Confluence space key to scope search" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["--search", params.query];
      if (params.space) args.push("--space", params.space);
      const { ok, out } = run("conf", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "conf_view",
    label: "Confluence View",
    description: "View a Confluence page by ID or title.",
    promptSnippet: "conf_view(page_id) | conf_view(title, space)",
    promptGuidelines: [
      "page_id is the numeric Confluence page ID.",
      "Or provide title + space to look up by name.",
    ],
    parameters: Type.Object({
      page_id: Type.Optional(Type.String({ description: "Numeric Confluence page ID" })),
      title: Type.Optional(Type.String({ description: "Page title to look up" })),
      space: Type.Optional(Type.String({ description: "Space key (required when using title)" })),
    }),
    execute: async (_id, params, signal) => {
      if (!params.page_id && !params.title) return text("Provide page_id or title.");
      const args = params.page_id
        ? ["--view", params.page_id]
        : ["--view", "--title", params.title!, ...(params.space ? ["--space", params.space] : [])];
      const { ok, out } = run("conf", args, 20_000, signal);
      return text(ok ? out : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "conf_comment",
    label: "Confluence Comment",
    description: "Add a comment to a Confluence page.",
    promptSnippet: "conf_comment(page_id, comment)",
    promptGuidelines: ["comment supports plain text; HTML is accepted too."],
    parameters: Type.Object({
      page_id: Type.String({ description: "Numeric Confluence page ID" }),
      comment: Type.String({ description: "Comment text (plain text or HTML)" }),
    }),
    execute: async (_id, params, signal) => {
      const { ok, out } = withTmpFile(params.comment, (p) =>
        run("conf", ["--comment", params.page_id, "--file", p], 20_000, signal)
      );
      return text(ok ? `✓ Comment added.\n${out}` : `✗ Failed:\n${out}`);
    },
  });

  pi.registerTool({
    name: "conf_post",
    label: "Confluence Post Page",
    description: "Create a new Confluence page in a space.",
    promptSnippet: "conf_post(title, space, content, parent_id?)",
    promptGuidelines: [
      "content is the page body (HTML or plain text).",
      "parent_id nests the page under an existing page.",
    ],
    parameters: Type.Object({
      title: Type.String({ description: "Page title" }),
      space: Type.String({ description: "Space key e.g. KOUFU" }),
      content: Type.String({ description: "Page body (HTML or plain text)" }),
      parent_id: Type.Optional(Type.String({ description: "Parent page ID to nest under" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["--post", "--title", params.title, "--space", params.space];
      if (params.parent_id) args.push("--parent", params.parent_id);
      const { ok, out } = withTmpFile(params.content, (p) =>
        run("conf", [...args, "--file", p], 30_000, signal)
      );
      return text(ok ? `✓ Page created.\n${out}` : `✗ Failed:\n${out}`);
    },
  });
}

// ── GitHub (gh CLI) ───────────────────────────────────────────────────────────

function registerGhTools(pi: ExtensionAPI) {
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

// ── Entry point ───────────────────────────────────────────────────────────────

export function registerMessagingTools(pi: ExtensionAPI) {
  registerWaTools(pi);
  registerTeamsTools(pi);
  registerJiraTools(pi);
  registerConfluenceTools(pi);
  registerGhTools(pi);
}
