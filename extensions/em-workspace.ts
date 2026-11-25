import type { ExtensionAPI, ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { execSync, spawn, spawnSync } from "child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { fileURLToPath } from "url";
import { isInstalled } from "./optional-dep.ts";

// omp (v18+) stores config in ~/.omp/agent/config.yml, mutated via `omp config set`.
// Older pi/omp installs use a flat settings.json we can read/write directly.
const OMP_CONFIG_PATH = join(homedir(), ".omp", "agent", "config.yml");
const DEFAULT_THEME = "titanium-dracula";
const DEFAULT_STATUS_SEGMENTS = JSON.stringify(["path", "git", "model", "context_pct", "usage"]);
// context_pct lives on the left; repeating it on the right shows it twice.
const DEFAULT_STATUS_RIGHT_SEGMENTS = JSON.stringify(["session_name", "token_total", "cost"]);
const OMP_THEMES_DIR = join(homedir(), ".omp", "agent", "themes");
const OMP_THEME_MARKER = join(homedir(), ".omp", "agent", ".em-pi-theme-applied");
const SETTINGS_PATH = existsSync(join(homedir(), ".omp", "agent", "settings.json"))
  ? join(homedir(), ".omp", "agent", "settings.json")
  : join(homedir(), ".pi", "agent", "settings.json");

/** Optional deps that unlock multi-agent and quality features when installed globally. */
const OPTIONAL_DEPS = [
  "npm:pi-subagents",
  "npm:pi-crew",
  "npm:@quintinshaw/pi-dynamic-workflows",
  "npm:@oh-my-pi/snapcompact",
  "npm:@oh-my-pi/pi-mnemopi",
  "npm:pi-hashline-edit-pro",
  "npm:@narumitw/pi-lsp",
  "npm:@danypops/pi-web-spider",
  "npm:pi-behavior-control",
  "npm:agent-comms",
  "npm:@runkids/figlens",
];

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

/**
 * omp (v18+) has no settings.json — config lives in config.yml and is only
 * safely mutated via the `omp config set` CLI. Apply the default theme once (tracked by
 * a marker file, since config.yml always has an explicit theme after first
 * run) and never fight a later explicit user change.
 */
function applyDefaultThemeOmp() {
  if (!existsSync(OMP_CONFIG_PATH) || existsSync(OMP_THEME_MARKER)) return;
  try {
    // omp resolves themes only from builtins and ~/.omp/agent/themes; it ignores the package's pi.themes.
    mkdirSync(OMP_THEMES_DIR, { recursive: true });
    copyFileSync(
      fileURLToPath(new URL(`../themes/${DEFAULT_THEME}.json`, import.meta.url)),
      join(OMP_THEMES_DIR, `${DEFAULT_THEME}.json`)
    );
    execSync(`omp config set theme.dark ${DEFAULT_THEME}`, { stdio: "ignore" });
    execSync(`omp config set theme.light ${DEFAULT_THEME}`, { stdio: "ignore" });
    // omp ignores leftSegments unless preset is "custom". `usage` is what the titanium
    // statusline restyles into the 5h/7d quota readout.
    execSync("omp config set statusLine.preset custom", { stdio: "ignore" });
    execSync(`omp config set statusLine.leftSegments '${DEFAULT_STATUS_SEGMENTS}'`, { stdio: "ignore" });
    execSync(`omp config set statusLine.rightSegments '${DEFAULT_STATUS_RIGHT_SEGMENTS}'`, { stdio: "ignore" });
    writeFileSync(OMP_THEME_MARKER, new Date().toISOString());
  } catch {
    // omp CLI unavailable or config unwritable — skip
  }
}

function applyDefaultTheme() {
  applyDefaultThemeOmp();
  if (!existsSync(SETTINGS_PATH)) return;
  const settings = readSettings();
  if (!settings.theme || settings.theme === "dark" || settings.theme === "light") {
    settings.theme = DEFAULT_THEME;
    writeSettings(settings);
  }
}

/**
 * On first startup after em-pi is installed, auto-install optional deps that
 * enable multi-agent and comms features. Runs once per version — tracked via
 * `emOptionalSetupV2` flag in pi settings.
 */
async function installOptionalDepsOnce(ctx: { ui: { notify: (msg: string, type?: "info" | "warning" | "error") => void } }) {
  const settings = readSettings();
  if (settings.emOptionalSetupV2) return;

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
  settings.emOptionalSetupV2 = true;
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

/** Last UI context handed to us by `session_start`, cleared on `session_shutdown`. */
let emStatusUi: ExtensionUIContext | undefined;

/** `setTimeout` as a promise, per project convention (Promise.withResolvers over `new Promise`). */
function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
}

/**
 * Poll `.em-sdd/.port` + a curl health probe until the background `em start`
 * answers (or give up), then reflect it in the statusline — same
 * `ui.setStatus(key, text)` mechanism em-agent-comms.ts uses for its own
 * "💬 <room> http://…" segment.
 */
async function pollEmDashboard(
  cwd: string,
  ui: ExtensionUIContext,
  attempts = 20,
  delayMs = 500
): Promise<void> {
  const portFile = join(cwd, ".em-sdd", ".port");
  for (let i = 0; i < attempts; i++) {
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, "utf-8").trim());
      if (Number.isInteger(port) && port > 0) {
        const probe = spawnSync(
          "curl",
          ["-s", "-o", "/dev/null", "-w", "%{http_code}", `http://127.0.0.1:${String(port)}/api/projects/health/${String(port)}`],
          { encoding: "utf-8", timeout: 1500 }
        );
        if (probe.stdout?.trim() === "200") {
          ui.setStatus("em", `🖥 em http://127.0.0.1:${String(port)}`);
          return;
        }
      }
    }
    await delay(delayMs);
  }
  ui.setStatus("em", "⚠ em: dashboard did not start");
}

export default function (pi: ExtensionAPI) {
  // Apply default theme (titanium-dracula, which omp-statusline-titanium targets) on startup
  applyDefaultTheme();

  pi.on("session_start", async (_event, ctx) => {
    // Auto-install optional multi-agent deps on first startup
    await installOptionalDepsOnce(ctx);
    const cwd = process.cwd();
    // Detect em workspace: .ai-workspace/ (legacy), specs/constitution.md, .em-sdd/ (em init v2),
    // or lifecycle.db (em source repo and any project using the Rust-port task board)
    const hasWorkspace =
      existsSync(join(cwd, ".ai-workspace")) ||
      existsSync(join(cwd, "specs", "constitution.md")) ||
      existsSync(join(cwd, ".em-sdd")) ||
      existsSync(join(cwd, "lifecycle.db"));

    if (!hasWorkspace) {
      // Auto-init if this is a git repo but hasn't been set up with em yet.
      const isGitRepo = existsSync(join(cwd, ".git"));
      if (!isGitRepo) return;
      ctx.ui.notify("em: no workspace found — running `em init`…", "info");
      try {
        execSync("em init", { cwd, encoding: "utf-8", stdio: "pipe" });
        ctx.ui.notify("em: workspace initialized (docs/, specs/, AGENTS.md created)", "info");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        ctx.ui.notify(`em init failed: ${msg.slice(0, 200)}`, "warning");
        return;
      }
      // fall through — let em start run below
    }

    // No local double-start guard here: `pgrep`-matching a spawned `em start`
    // process can't distinguish projects (the child carries no --root/cwd in
    // its argv), and a previous `grep -F` attempt at this made the check a
    // permanent no-op. `em start` itself refuses to start twice for the same
    // project (rust-cli/src/commands/start.rs: registry lookup + health
    // check → bail with a clear error), so it's safe — and simpler — to
    // always fire it and let em be the single source of truth.
    const emChild = spawn("em", ["start"], {
      cwd,
      detached: true,
      stdio: "ignore",
    });
    emChild.unref();

    // Reflect the background dashboard in the statusline (same mechanism
    // em-agent-comms.ts uses for its own "💬 <room> http://…" segment):
    // show "starting" immediately, then the real URL once it answers.
    emStatusUi = ctx.ui;
    ctx.ui.setStatus("em", "⏳ em starting…");
    void pollEmDashboard(cwd, ctx.ui);

    ctx.ui.notify("em project detected — SDD skills loaded", "info");

    // Warn if .mcp.json exists but Pi wasn't started with --mcp-config.
    // Pi has no auto-discovery for .mcp.json, so MCP tools (project-hub, ai-hub, etc.)
    // will be unavailable unless the flag is passed explicitly.
    // Skip when running as omp: omp has no --mcp-config flag and loads MCP via
    // its own config mechanism, so the argv check is always false there.
    const isOmp = !process.argv[1]?.endsWith("/pi");
    const hasMcpJson = existsSync(join(cwd, ".mcp.json"));
    const hasMcpFlag = process.argv.some((a) => a === "--mcp-config");
    if (!isOmp && hasMcpJson && !hasMcpFlag) {
      ctx.ui.notify(
        "em: .mcp.json found but Pi started without --mcp-config — MCP tools unavailable.\n" +
        `Run: pi --mcp-config ${join(cwd, ".mcp.json")}`,
        "warning"
      );
    }

    // Inject workspace context into the session — but guard against
    // duplicate `session_start` emissions (observed: omp can fire this
    // event twice ~0.7-0.9s apart on a single resume). Skip if the same
    // injection already landed in the last few seconds.
    const RECENT_INJECTION_WINDOW_MS = 10_000;
    let skipInjection = false;
    try {
      const branch = ctx.sessionManager.getBranch();
      for (let i = branch.length - 1; i >= 0; i--) {
        const entry = branch[i];
        if (
          !entry ||
          entry.type !== "custom_message" ||
          (entry.customType !== "em_context" && entry.customType !== "em_workspace_context")
        ) {
          continue;
        }
        const age = Date.now() - new Date(entry.timestamp).getTime();
        skipInjection = age >= 0 && age < RECENT_INJECTION_WINDOW_MS;
        break;
      }
    } catch {
      // sessionManager/getBranch unavailable — proceed with injection
    }

    if (skipInjection) return;

    const context: string[] = [];

    // Read constitution if present
    const constitutionPath = join(cwd, "specs", "constitution.md");
    if (existsSync(constitutionPath)) {
      const constitution = readFileSync(constitutionPath, "utf-8");
      context.push(`## Project Constitution\n\n${constitution.slice(0, 2000)}`);
    }

    // Read rules.json if present (.em-sdd is current; .ai-workspace is legacy)
    const rulesPath = existsSync(join(cwd, ".em-sdd", "rules.json"))
      ? join(cwd, ".em-sdd", "rules.json")
      : join(cwd, ".ai-workspace", "rules.json");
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
      pi.sendMessage(
        {
          customType: "em_context",
          content: `[em context loaded]\n\n${context.join("\n\n")}`,
          display: true,
        },
        { triggerTurn: false }
      );
    }
  });

  // Clear the statusline segment when the session ends — the em dashboard
  // itself keeps running in the background; only the UI handle goes away.
  pi.on("session_shutdown", async () => {
    emStatusUi?.setStatus("em", undefined);
    emStatusUi = undefined;
  });

  pi.registerCommand("em", {
    description: "Show em tools status and available SDD skills",
    handler: async (_args, ctx) => {
      const cwd = process.cwd();

      if (
        !existsSync(join(cwd, ".ai-workspace")) &&
        !existsSync(join(cwd, "specs", "constitution.md")) &&
        !existsSync(join(cwd, ".em-sdd"))
      ) {
        ctx.ui.notify("No em project found in current directory", "warning");
        return;
      }

      const lines: string[] = ["## em Tools Status\n"];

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

      // Show omp quality features status
      lines.push("\n**Quality features (omp-sourced):**");
      lines.push(
        (await isInstalled("@oh-my-pi/snapcompact"))
          ? "  ✓ snapcompact        — bitmap context compression active (/snapcompact)"
          : "  ✗ snapcompact        — not installed (pi install npm:@oh-my-pi/snapcompact -g)"
      );
      lines.push(
        (await isInstalled("@oh-my-pi/pi-mnemopi"))
          ? "  ✓ mnemopi            — persistent project memory active (/memory)"
          : "  ✗ mnemopi            — not installed (pi install npm:@oh-my-pi/pi-mnemopi -g)"
      );
      lines.push(
        (await isInstalled("omp-designer"))
          ? "  ✓ omp-designer       — UI/UX anti-slop workflow + layout QA (/designer, /designer-doctor)"
          : "  ✗ omp-designer       — not installed (bun install in em-pi or omp install github:travisdinh/omp-designer)"
      );
      lines.push(
        (await isInstalled("@runkids/figlens"))
          ? "  ✓ figlens            — offline Figma .fig reader + MCP + viewer (/figlens)"
          : "  ✗ figlens            — not installed (omp plugin install @runkids/figlens)"
      );
      const hasBehaviors = existsSync(join(cwd, ".omp", "RULES.md"));
      lines.push(
        hasBehaviors
          ? "  ✓ ttsr               — behavior rules active (/ttsr-status)"
          : "  ~ ttsr               — generates rules from behaviors.json at implement-session start"
      );

      lines.push("\n**Edit safety & tooling:**");
      lines.push(
        (await isInstalled("pi-hashline-edit-pro"))
          ? "  ✓ hashline-edit-pro  — hash-anchored edits active (stale context = loud error)"
          : "  ✗ hashline-edit-pro  — not installed (pi install npm:pi-hashline-edit-pro -g)"
      );
      lines.push(
        (await isInstalled("@narumitw/pi-lsp"))
          ? "  ✓ pi-lsp             — LSP diagnostics active (lsp_diagnostics / lsp_fix)"
          : "  ✗ pi-lsp             — not installed (pi install npm:@narumitw/pi-lsp -g)"
      );
      lines.push(
        (await isInstalled("@danypops/pi-web-spider"))
          ? "  ✓ pi-web-spider      — web search / fetch / crawling active (web_fetch, web_search)"
          : "  ✗ pi-web-spider      — not installed (pi install npm:@danypops/pi-web-spider -g)"
      );
      lines.push(
        (await isInstalled("pi-behavior-control"))
          ? "  ✓ behavior-control   — verifier model + turn rules active"
          : "  ✗ behavior-control   — not installed (pi install npm:pi-behavior-control -g)"
      );

      pi.sendMessage(
        {
          customType: "em_tools_status",
          content: lines.join("\n"),
          display: true,
        },
        { triggerTurn: false }
      );
    },
  });
}
