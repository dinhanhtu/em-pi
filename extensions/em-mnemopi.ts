/**
 * em-mnemopi extension
 *
 * Gives Pi agents persistent SQLite memory between sessions via
 * @oh-my-pi/pi-mnemopi. The em workspace uses project-scoped memory by
 * default so facts learned about one project don't bleed into others.
 *
 * What gets remembered (auto, mid-session):
 *   - retain("…") — agent writes an explicit fact to keep
 *   - retain is called automatically from sdd-implement after each task
 *
 * What gets injected (session start):
 *   - A compact memory summary for the current project, surfaced as a
 *     [project memory] context block so the agent knows prior decisions.
 *
 * Activation:
 *   - Requires @oh-my-pi/pi-mnemopi to be installed (optional peer dep).
 *   - Gracefully absent when not installed — logs once and skips.
 *   - Disable per-session: set EM_MNEMOPI=0
 *
 * Commands:
 *   /memory          — show recall interface
 *   /memory recall   — search memory for a query
 *   /memory stats    — database statistics
 *   /memory clear    — wipe project memory
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync } from "fs";
import { homedir } from "os";
import { basename, join } from "path";

const DISABLED = process.env.EM_MNEMOPI === "0";

type MnemopiModule = typeof import("@oh-my-pi/pi-mnemopi");

export default function (pi: ExtensionAPI) {
  if (DISABLED) return;

  let mnemopiMod: MnemopiModule | null = null;
  let memoryInstance: InstanceType<MnemopiModule["Mnemopi"]> | null = null;

  async function loadMnemopi(): Promise<MnemopiModule | null> {
    if (mnemopiMod !== null) return mnemopiMod;
    try {
      mnemopiMod = await import("@oh-my-pi/pi-mnemopi");
      return mnemopiMod;
    } catch {
      return null;
    }
  }

  function projectSlug(cwd: string): string {
    // Walk up to find .ai-workspace root; fall back to cwd basename
    let dir = cwd;
    for (let i = 0; i < 8; i++) {
      if (existsSync(join(dir, ".ai-workspace"))) return basename(dir);
      const parent = join(dir, "..");
      if (parent === dir) break;
      dir = parent;
    }
    return basename(cwd);
  }

  function dbPath(): string {
    // omp installs to ~/.omp/mnemopi/; fall back to ~/.pi/mnemopi/ for legacy pi installs
    return existsSync(join(homedir(), ".omp", "mnemopi"))
      ? join(homedir(), ".omp", "mnemopi")
      : join(homedir(), ".pi", "mnemopi");
  }

  async function getMemory(
    mod: MnemopiModule,
    cwd: string
  ): Promise<InstanceType<MnemopiModule["Mnemopi"]>> {
    if (memoryInstance) return memoryInstance;
    const bank = projectSlug(cwd);
    memoryInstance = new mod.Mnemopi({
      dbPath: join(dbPath(), `${bank}.db`),
      bank,
      noEmbeddings: !process.env.MNEMOPI_EMBEDDING_API_URL,
    });
    return memoryInstance;
  }

  // On session start: inject compact project memory into context
  pi.on("session_start", async (_event, ctx) => {
    const cwd = process.cwd();
    const mod = await loadMnemopi();
    if (!mod) return;

    try {
      const mem = await getMemory(mod, cwd);
      const results = await mem.recall("project summary decisions constraints", 10);
      if (results.length === 0) return;

      const lines = [
        "[project memory — from prior sessions]",
        "",
        ...results.map((r) => `• ${r.content.trim()}`),
        "",
        "(Use /memory recall <query> for targeted recall. Treat as heuristic context, not authoritative source.)",
      ];

      await pi.sendUserMessage(lines.join("\n"));
    } catch (err) {
      console.error(`em-mnemopi: recall on session_start failed — ${String(err)}`);
    }
  });

  // /memory command
  pi.registerCommand("memory", {
    description: "Project memory: recall, stats, clear (powered by mnemopi)",
    handler: async (args, ctx) => {
      const cwd = process.cwd();
      const mod = await loadMnemopi();

      if (!mod) {
        ctx.ui.notify(
          "mnemopi not installed. Run: pi install npm:@oh-my-pi/pi-mnemopi -g",
          "warning"
        );
        return;
      }

      const parts = (args ?? "").trim().split(/\s+/);
      const subcommand = parts[0];
      const rest = parts.slice(1).join(" ");

      const mem = await getMemory(mod, cwd);

      if (!subcommand || subcommand === "help") {
        const lines = [
          "## Project Memory (mnemopi)\n",
          "Commands:",
          "  /memory recall <query>   — search memory",
          "  /memory stats            — database stats",
          "  /memory clear            — wipe all project memory",
        ];
        await pi.sendUserMessage(lines.join("\n"));
      }

      if (subcommand === "recall" || subcommand === "search") {
        const query = rest || "recent decisions constraints";
        const results = await mem.recall(query, 8);

        if (results.length === 0) {
          await pi.sendUserMessage(
            `No memory found for: **${query}**\n\nUse \`/memory stats\` to check if memory has been populated.`
          );
          return;
        }

        const lines = [`## Memory: "${query}"\n`];
        for (const r of results) {
          const score = typeof r.score === "number" ? ` _(score: ${r.score.toFixed(2)})_` : "";
          lines.push(`- ${r.content.trim()}${score}`);
        }
        await pi.sendUserMessage(lines.join("\n"));
        return;
      }

      if (subcommand === "stats") {
        const stats = mem.getStats();
        const lines = [
          "## Memory Stats\n",
          `**Bank:** ${projectSlug(cwd)}`,
          `**Total entries:** ${stats.total_memories ?? "?"}`,
          `**DB path:** ${join(dbPath(), `${projectSlug(cwd)}.db`)}`,
        ];
        await pi.sendUserMessage(lines.join("\n"));
        return;
      }

      if (subcommand === "clear" || subcommand === "reset") {
        mem.close();
        memoryInstance = null;
        const { unlinkSync } = await import("fs");
        const path = join(dbPath(), `${projectSlug(cwd)}.db`);
        try {
          unlinkSync(path);
          ctx.ui.notify("Project memory cleared.", "info");
        } catch {
          ctx.ui.notify("Memory DB not found or already cleared.", "warning");
        }
        return;
      }

      ctx.ui.notify(`Unknown memory subcommand: ${subcommand}. Try /memory help.`, "warning");
    },
  });
}
