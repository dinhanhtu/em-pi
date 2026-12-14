import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { text } from "../utils.ts";
import { run, withTmpFile } from "./shared.ts";

export function registerConfluenceTools(pi: ExtensionAPI) {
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
