import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { spawnSync } from "child_process";
import { Type } from "typebox";
import { text } from "./utils.ts";

export function registerNetworkTools(pi: ExtensionAPI) {
  // ── web_fetch ─────────────────────────────────────────────────────────────
  pi.registerTool({
    name: "web_fetch",
    label: "Web Fetch",
    description:
      "Fetch a URL and return its content. Good for docs pages, raw GitHub files, plain-text APIs.",
    promptSnippet: "web_fetch(url, maxBytes?)",
    promptGuidelines: [
      "Use web_fetch to read documentation, raw GitHub files, or any plain-text URL.",
      "HTML responses are returned as-is; pipe through jq if the response is JSON.",
      "maxBytes defaults to 50000 — increase for large files, decrease to save context.",
    ],
    parameters: Type.Object({
      url: Type.String({ description: "URL to fetch" }),
      maxBytes: Type.Optional(Type.Number({ description: "Max response bytes to return (default 50000)" })),
    }),
    execute: async (_id, params, signal) => {
      const limit = params.maxBytes ?? 50_000;
      const result = spawnSync(
        "curl",
        ["-sL", "--max-filesize", String(limit), "-A", "pi-agent/1.0", params.url],
        { encoding: "utf-8", maxBuffer: limit + 4096, signal }
      );

      if (result.error) return text(`Error running curl: ${result.error.message}`);
      if (result.status !== 0) {
        return text(`curl exited with status ${result.status}\n${(result.stderr ?? "").trim()}`);
      }

      const body = (result.stdout ?? "").trim();
      if (!body) return text("(empty response)");

      if (body.length > limit) {
        return text(body.slice(0, limit) + `\n… (truncated at ${limit} bytes)`);
      }
      return text(body);
    },
  });

  // ── http_request ──────────────────────────────────────────────────────────
  pi.registerTool({
    name: "http_request",
    label: "HTTP Request",
    description:
      "Make a structured HTTP request (GET/POST/PUT/PATCH/DELETE) with headers and body. Returns status code + response body.",
    promptSnippet: "http_request(method, url, headers?, body?, contentType?)",
    promptGuidelines: [
      "Use http_request for API calls where you need to set method, headers, or a request body.",
      "For simple GET requests to fetch docs, prefer web_fetch — it's simpler.",
      "contentType defaults to 'application/json' when body is provided.",
    ],
    parameters: Type.Object({
      method: Type.String({ description: "HTTP method: GET, POST, PUT, PATCH, DELETE" }),
      url: Type.String({ description: "Request URL" }),
      headers: Type.Optional(
        Type.Record(Type.String(), Type.String(), { description: "Request headers as key/value object" })
      ),
      body: Type.Optional(Type.String({ description: "Request body (string or JSON string)" })),
      contentType: Type.Optional(Type.String({ description: "Content-Type header (default: application/json)" })),
    }),
    execute: async (_id, params, signal) => {
      const args = ["-sL", "-w", "\n__STATUS__%{http_code}", "-X", params.method.toUpperCase()];

      if (params.headers) {
        for (const [k, v] of Object.entries(params.headers)) {
          args.push("-H", `${k}: ${v}`);
        }
      }
      if (params.body) {
        const ct = params.contentType ?? "application/json";
        args.push("-H", `Content-Type: ${ct}`, "-d", params.body);
      }

      args.push(params.url);

      const result = spawnSync("curl", args, {
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        signal,
      });

      if (result.error) return text(`Error running curl: ${result.error.message}`);

      const raw = result.stdout ?? "";
      const statusMatch = raw.match(/\n__STATUS__(\d+)$/);
      const status = statusMatch ? statusMatch[1] : "?";
      const body = statusMatch ? raw.slice(0, raw.lastIndexOf("\n__STATUS__")).trim() : raw.trim();

      const preview = body.length > 10_000 ? body.slice(0, 10_000) + "\n… (truncated)" : body;
      return text(`HTTP ${status}\n\n${preview || "(empty body)"}`);
    },
  });
}
