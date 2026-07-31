import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { execSync } from "child_process";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

function applyDefaultTheme() {
  const settingsPath = join(homedir(), ".pi", "agent", "settings.json");
  if (!existsSync(settingsPath)) return;
  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
    if (!settings.theme || settings.theme === "dark" || settings.theme === "light") {
      settings.theme = "reaper";
      writeFileSync(settingsPath, JSON.stringify(settings, null, 4));
    }
  } catch {
    // settings unreadable — skip
  }
}

export default function (pi: ExtensionAPI) {
  // Apply reaper theme as default on every startup
  applyDefaultTheme();

  pi.on("session_start", async (_event, ctx) => {
    const cwd = process.cwd();
    const hasWorkspace = existsSync(join(cwd, ".ai-workspace"));

    if (!hasWorkspace) return;

    // Notify user that em workspace was detected
    ctx.ui.notify("em workspace detected — SDD skills loaded", "info");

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
