import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

const SETTINGS_PATH = join(homedir(), ".pi", "agent", "settings.json");

/** Optional deps that unlock multi-agent features when installed globally. */
const OPTIONAL_DEPS = ["npm:pi-subagents", "npm:pi-crew", "npm:@quintinshaw/pi-dynamic-workflows"];

function readSettings(): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function writeSettings(settings: Record<string, unknown>) {
  try {
    writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 4));
  } catch {
    // settings unwritable — skip
  }
}

function applyDefaultTheme() {
  if (!existsSync(SETTINGS_PATH)) return;
  const settings = readSettings();
  if (!settings.theme || settings.theme === "dark" || settings.theme === "light") {
    settings.theme = "reaper";
    writeSettings(settings);
  }
}

/**
 * On first startup after em-pi is installed, auto-install optional deps that
 * enable multi-agent features (pi-subagents, pi-crew). Runs once — tracked via
 * `emMultiAgentSetup` flag in pi settings.
 */
async function installOptionalDepsOnce(ctx: { ui: { notify: (msg: string, level: string) => void } }) {
  const settings = readSettings();
  if (settings.emMultiAgentSetup) return;

  const installed: string[] = [];
  const failed: string[] = [];

  for (const dep of OPTIONAL_DEPS) {
    try {
      execSync(`pi install ${dep} -g`, { stdio: "pipe", timeout: 30_000 });
      installed.push(dep);
    } catch {
      failed.push(dep);
    }
  }

  // Mark setup done regardless — don't retry on every startup
  settings.emMultiAgentSetup = true;
  writeSettings(settings);

  if (installed.length > 0) {
    ctx.ui.notify(`em: installed multi-agent deps: ${installed.join(", ")}`, "info");
  }
  if (failed.length > 0) {
    ctx.ui.notify(
      `em: optional deps not installed (run manually): ${failed.map((d) => `pi install ${d} -g`).join(" && ")}`,
      "warning"
    );
  }
}

export default function (pi: ExtensionAPI) {
  // Apply reaper theme as default on every startup
  applyDefaultTheme();

  pi.on("session_start", async (_event, ctx) => {
    // Auto-install optional multi-agent deps on first startup
    await installOptionalDepsOnce(ctx);
    const cwd = process.cwd();
    const hasWorkspace = existsSync(join(cwd, ".ai-workspace"));

    if (!hasWorkspace) return;

    // Notify user that em workspace was detected
    ctx.ui.notify("em workspace detected — SDD skills loaded", "info");

    // Warn if .mcp.json exists but Pi wasn't started with --mcp-config.
    // Pi has no auto-discovery for .mcp.json, so MCP tools (project-hub, ai-hub, etc.)
    // will be unavailable unless the flag is passed explicitly.
    const hasMcpJson = existsSync(join(cwd, ".mcp.json"));
    const hasMcpFlag = process.argv.some((a) => a === "--mcp-config");
    if (hasMcpJson && !hasMcpFlag) {
      ctx.ui.notify(
        "em: .mcp.json found but Pi started without --mcp-config — MCP tools unavailable.\n" +
        `Run: pi --mcp-config ${join(cwd, ".mcp.json")}`,
        "warning"
      );
    }

    // Inject workspace context into the session
    const context: string[] = [];

    // Read constitution if present
    const constitutionPath = join(cwd, "specs", "constitution.md");
    if (existsSync(constitutionPath)) {
      const constitution = readFileSync(constitutionPath, "utf-8");
      context.push(`## Project Constitution\n\n${constitution.slice(0, 2000)}`);
    }

    // Read rules.json if present
    const rulesPath = join(cwd, ".ai-workspace", "rules.json");
    if (existsSync(rulesPath)) {
      try {
        const rules = JSON.parse(readFileSync(rulesPath, "utf-8"));
        if (rules.code_quality) {
          context.push(
            `## Code Quality Rules\n\n${JSON.stringify(rules.code_quality, null, 2).slice(0, 1000)}`
          );
        }
      } catch {
        // rules.json malformed — skip silently
      }
    }

    if (context.length > 0) {
      await pi.sendUserMessage(
        `[em workspace context loaded]\n\n${context.join("\n\n")}`,
        { role: "system" }
      );
    }
  });

  // Register /em command for quick workspace status
  pi.registerCommand("em", {
    description: "Show em workspace status and available SDD skills",
    handler: async (_args, ctx) => {
      const cwd = process.cwd();

      if (!existsSync(join(cwd, ".ai-workspace"))) {
        ctx.ui.notify("No em workspace found in current directory", "warning");
        return;
      }

      const lines: string[] = ["## em Workspace Status\n"];

      // Check for specs
      try {
        const specs = execSync("ls specs/ 2>/dev/null | grep -E '^[0-9]{3}-'", {
          cwd,
          encoding: "utf-8",
        })
          .trim()
          .split("\n")
          .filter(Boolean);

        if (specs.length > 0) {
          lines.push(`**Features in specs/:** ${specs.length}`);
          specs.slice(0, 5).forEach((s) => lines.push(`  - ${s}`));
          if (specs.length > 5) lines.push(`  - … and ${specs.length - 5} more`);
        } else {
          lines.push("**Features in specs/:** none yet");
        }
      } catch {
        lines.push("**Features in specs/:** (could not read)");
      }

      lines.push("\n**Available SDD skills:**");
      lines.push("  /skill:sdd-workflow   — full pipeline (recommended starting point)");
      lines.push("  /skill:sdd-feature    — specify → plan → tasks");
      lines.push("  /skill:sdd-implement  — implement tasks");
      lines.push("  /skill:sdd-fix        — diagnose and fix a bug");
      lines.push("  /skill:ws-commit      — conventional commit");
      lines.push("  /skill:ws-review      — review staged changes");
      lines.push("  /skill:ws-lint        — run lint and format checks");
      lines.push("  /skill:ws-daily       — daily summary and next steps");

      await pi.sendUserMessage(lines.join("\n"), { role: "assistant" });
    },
  });
}
