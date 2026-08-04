/**
 * em-ttsr extension
 *
 * Generates Pi TTSR (Time-Traveling Stream Rules) from a feature's
 * behaviors.json at the start of an sdd-implement session. Rules abort
 * the model's stream mid-token when the output would violate a behavior
 * constraint, inject the rule as a system reminder, and let Pi retry —
 * no context tax on every turn, only fired when a violation starts.
 *
 * How it works:
 *   1. On session_start, if .ai-workspace/ exists in cwd, check for
 *      specs/{slug}/behaviors.json (or behaviors.md).
 *   2. Parse constraint rules tagged with enforcement: "strict" or "guard".
 *   3. Write .omp/RULES.md (project sticky rules, nearest-ancestor format).
 *      Pi's capability discovery picks this up automatically.
 *   4. On session end, remove the generated RULES.md so rules don't linger.
 *
 * The slug is resolved from:
 *   - EM_SLUG env var (set by em orchestrate or sdd-implement)
 *   - The first feature with remaining todo tasks (fallback scan)
 *
 * Rule format (Pi RULES.md, always-apply sticky):
 *
 *   ## em-sdd: <behavior-id> — <title>
 *   <!-- trigger: <pattern> -->
 *   <constraint description from behavior>
 *
 * Disable: set EM_TTSR=0 to skip rule injection entirely.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join } from "path";

const DISABLED = process.env.EM_TTSR === "0";

interface Behavior {
  id?: string;
  title?: string;
  description?: string;
  // SDD standard fields
  constraint?: string;
  enforcement?: "strict" | "guard" | "advisory";
  trigger?: string;
  domain?: string;
  // em/AIW project store fields (behaviors.jsonl format)
  rule?: string;           // em uses "rule" instead of "constraint"
  priority?: string;       // em uses P0/P1/P2 — treat P0/P1 as strict
  status?: string;         // em uses "active" / "deprecated"
  feature?: string;        // feature slug this behavior belongs to
  given?: string;
  when?: string;
  then?: string;
}

function parseJsonl(text: string): Behavior[] {
  const results: Behavior[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      results.push(JSON.parse(trimmed) as Behavior);
    } catch {
      // skip malformed lines
    }
  }
  return results;
}

function loadBehaviors(cwd: string, slug: string): Behavior[] {
  const candidates = [
    // Per-feature: prefer .jsonl (em's format), then .json, then .md
    join(cwd, "specs", slug, "behaviors.jsonl"),
    join(cwd, "specs", slug, "behaviors.json"),
    join(cwd, "specs", slug, "behaviors.md"),
    // Global project behavior store (em: specs/behaviors.jsonl)
    join(cwd, "specs", "behaviors.jsonl"),
    join(cwd, "specs", "behaviors.json"),
  ];

  for (const path of candidates) {
    if (!existsSync(path)) continue;

    const text = readFileSync(path, "utf-8");

    if (path.endsWith(".jsonl")) {
      const all = parseJsonl(text);
      // For per-feature files, return all. For global store, filter to this slug.
      const isGlobal = !path.includes(slug);
      return isGlobal ? all.filter((b) => !b.feature || b.feature === slug) : all;
    }

    if (path.endsWith(".json")) {
      try {
        const raw = JSON.parse(text);
        const items: Behavior[] = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.behaviors)
          ? raw.behaviors
          : [];
        return items;
      } catch {
        return [];
      }
    }

    // .md: look for fenced JSON/JSONL block
    const jsonMatch = text.match(/```(?:json|jsonl)\s*([\s\S]+?)```/);
    if (jsonMatch) {
      try {
        const raw = JSON.parse(jsonMatch[1].trim());
        return Array.isArray(raw) ? raw : Array.isArray(raw?.behaviors) ? raw.behaviors : [];
      } catch {
        return parseJsonl(jsonMatch[1]);
      }
    }
  }

  return [];
}

function findFirstTodoSlug(cwd: string): string | null {
  const specsDir = join(cwd, "specs");
  if (!existsSync(specsDir)) return null;

  try {
    const { readdirSync } = require("fs") as typeof import("fs");
    const entries = readdirSync(specsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const tasksPath = join(specsDir, entry.name, "tasks.md");
      if (!existsSync(tasksPath)) continue;
      const content = readFileSync(tasksPath, "utf-8");
      if (/\btodo\b/i.test(content)) return entry.name;
    }
  } catch {
    // ignore
  }
  return null;
}

function isEnforceable(b: Behavior): boolean {
  // Skip deprecated/inactive behaviors (em format)
  if (b.status && b.status !== "active") return false;
  // Explicit enforcement field (SDD standard)
  if (b.enforcement === "strict" || b.enforcement === "guard") return true;
  if (b.enforcement === "advisory") return false;
  // em format: P0/P1 priority behaviors are enforceable
  if (b.priority === "P0" || b.priority === "P1") return true;
  // Has a constraint/rule text but no explicit advisory label
  if (b.constraint || b.rule) return true;
  return false;
}

function behaviorConstraintText(b: Behavior): string {
  if (b.constraint) return b.constraint;
  if (b.rule) return b.rule;
  // Synthesise from given/when/then
  const parts: string[] = [];
  if (b.given) parts.push(`Given ${b.given}`);
  if (b.when) parts.push(`when ${b.when}`);
  if (b.then) parts.push(`then ${b.then}`);
  return parts.join(", ") || b.description || "";
}

function behaviorsToRulesMarkdown(behaviors: Behavior[], slug: string): string {
  const enforceable = behaviors.filter(isEnforceable);

  if (enforceable.length === 0) return "";

  const lines: string[] = [
    `<!-- Generated by em-ttsr for feature: ${slug} — do not edit manually -->`,
    "",
  ];

  for (const b of enforceable) {
    const id = b.id ?? "unknown";
    const title = b.title ?? b.description?.slice(0, 60) ?? "constraint";
    const constraint = behaviorConstraintText(b);
    const trigger = b.trigger ?? inferTriggerPattern(b);
    const domain = b.domain ? ` [${b.domain}]` : "";

    lines.push(`## em-sdd: ${id} — ${title}${domain}`);
    if (trigger) lines.push(`<!-- trigger: ${trigger} -->`);
    lines.push(constraint.trim());
    lines.push("");
  }

  return lines.join("\n");
}

function inferTriggerPattern(b: Behavior): string {
  const text = (b.description ?? b.title ?? "").toLowerCase();

  // Infer common violation patterns from description keywords
  if (text.includes("sql injection") || text.includes("raw query")) {
    return "execute|query|raw_sql|format!\\(.*SELECT";
  }
  if (text.includes("unwrap") || text.includes("panic")) {
    return "\\.unwrap\\(\\)|\\.expect\\(";
  }
  if (text.includes("hardcode") || text.includes("secret") || text.includes("api.key")) {
    return `"sk-|"Bearer |password\\s*=\\s*"`;
  }
  if (text.includes("batch") || text.includes("multiple task")) {
    return "commit.*&&|&&.*commit";
  }
  return "";
}

export default function (pi: ExtensionAPI) {
  if (DISABLED) return;

  let writtenRulesPath: string | null = null;

  pi.on("session_start", async (_event, _ctx) => {
    const cwd = process.cwd();
    if (!existsSync(join(cwd, ".ai-workspace"))) return;

    const slug = process.env.EM_SLUG ?? findFirstTodoSlug(cwd);
    if (!slug) return;

    const behaviors = loadBehaviors(cwd, slug);
    if (behaviors.length === 0) return;

    const rulesContent = behaviorsToRulesMarkdown(behaviors, slug);
    if (!rulesContent.trim()) return;

    // Write to .omp/RULES.md — Pi's nearest-ancestor sticky rule discovery
    const ompDir = join(cwd, ".omp");
    if (!existsSync(ompDir)) {
      try {
        mkdirSync(ompDir, { recursive: true });
      } catch {
        return;
      }
    }

    const rulesPath = join(ompDir, "RULES.md");
    try {
      writeFileSync(rulesPath, rulesContent);
      writtenRulesPath = rulesPath;
      pi.logger?.info?.(
        `em-ttsr: wrote ${behaviors.filter((b) => b.enforcement !== "advisory").length} TTSR rules from ${slug}/behaviors.json`
      );
    } catch (err) {
      pi.logger?.warn?.(`em-ttsr: failed to write RULES.md — ${String(err)}`);
    }
  });

  pi.on("session_end", async () => {
    if (!writtenRulesPath) return;
    try {
      rmSync(writtenRulesPath, { force: true });
    } catch {
      // ignore — session end best-effort
    }
    writtenRulesPath = null;
  });

  // /ttsr-status command for debugging
  pi.registerCommand("ttsr-status", {
    description: "Show active em TTSR rules generated from behaviors.json",
    handler: async (_args, ctx) => {
      const cwd = process.cwd();
      const ompRulesPath = join(cwd, ".omp", "RULES.md");

      if (!existsSync(ompRulesPath)) {
        ctx.ui.notify("No em TTSR rules active (no .omp/RULES.md found).", "info");
        return;
      }

      const content = readFileSync(ompRulesPath, "utf-8");
      const ruleCount = (content.match(/^## em-sdd:/gm) ?? []).length;

      const lines = [
        `## em TTSR Rules\n`,
        `**Active rules:** ${ruleCount}`,
        `**Source:** ${ompRulesPath}`,
        `\n\`\`\`markdown`,
        content.slice(0, 1500),
        content.length > 1500 ? "\n…(truncated)" : "",
        "```",
      ];

      await pi.sendUserMessage(lines.join("\n"), { role: "assistant" });
    },
  });
}
