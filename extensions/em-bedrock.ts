import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

// omp installs to ~/.omp/agent/; fall back to ~/.pi/agent/ for legacy pi installs
const MODELS_PATH = existsSync(join(homedir(), ".omp", "agent", "models.json"))
  ? join(homedir(), ".omp", "agent", "models.json")
  : join(homedir(), ".pi", "agent", "models.json");
const MODELS_PATH_DISPLAY = MODELS_PATH.replace(homedir(), "~");

// Cross-region inference profile IDs (us.*) work across all US regions.
// Direct regional IDs (no prefix) require exact region match.
const BEDROCK_MODELS = [
  {
    id: "us.anthropic.claude-sonnet-4-6-20250731",
    name: "Claude Sonnet 4.6 (via Bedrock)",
    input: ["text", "image"],
    contextWindow: 200000,
    maxTokens: 8192,
  },
  {
    id: "us.anthropic.claude-haiku-4-5-20251001",
    name: "Claude Haiku 4.5 (via Bedrock)",
    input: ["text", "image"],
    contextWindow: 200000,
    maxTokens: 8192,
  },
  {
    id: "us.anthropic.claude-opus-4-5-20250514",
    name: "Claude Opus 4.5 (via Bedrock)",
    input: ["text", "image"],
    contextWindow: 200000,
    maxTokens: 8192,
  },
  {
    id: "us.amazon.nova-pro-v1:0",
    name: "Amazon Nova Pro (via Bedrock)",
    input: ["text", "image"],
    contextWindow: 300000,
    maxTokens: 5120,
  },
  {
    id: "us.amazon.nova-lite-v1:0",
    name: "Amazon Nova Lite (via Bedrock)",
    input: ["text", "image"],
    contextWindow: 300000,
    maxTokens: 5120,
  },
  {
    id: "us.amazon.nova-micro-v1:0",
    name: "Amazon Nova Micro (via Bedrock)",
    input: ["text"],
    contextWindow: 128000,
    maxTokens: 5120,
  },
];

function readModels(): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(MODELS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function writeModels(models: Record<string, unknown>) {
  writeFileSync(MODELS_PATH, JSON.stringify(models, null, 4));
}

function getAwsRegion(): string {
  return process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";
}

function hasAwsCredentials(): boolean {
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) return true;
  if (process.env.AWS_PROFILE) return true;
  return existsSync(join(homedir(), ".aws", "credentials"));
}

function bedrockBaseUrl(region: string): string {
  return `https://bedrock-runtime.${region}.amazonaws.com/v1`;
}

type RegisterResult = "registered" | "already-present" | "failed";

function registerBedrockProvider(region: string): RegisterResult {
  try {
    const models = readModels();
    const providers = (models.providers as Record<string, unknown>) ?? {};
    if (providers.bedrock) return "already-present";

    providers.bedrock = {
      baseUrl: bedrockBaseUrl(region),
      api: "openai-completions",
      compat: {
        supportsDeveloperRole: false,
        supportsReasoningEffort: false,
        sigv4: true,
        sigv4Service: "bedrock",
      },
      models: BEDROCK_MODELS,
    };
    models.providers = providers;
    writeModels(models);
    return "registered";
  } catch {
    return "failed";
  }
}

export default function (pi: ExtensionAPI) {
  // Auto-register Bedrock provider on session start if AWS creds are present.
  pi.on("session_start", async (_event, ctx) => {
    if (!hasAwsCredentials()) return;

    const models = readModels();
    const providers = (models.providers as Record<string, unknown>) ?? {};
    if (providers.bedrock) return;

    const region = getAwsRegion();
    const result = registerBedrockProvider(region);
    if (result === "registered") {
      ctx.ui.notify(
        `em-bedrock: Bedrock provider registered (${region}) — /bedrock status for details`,
        "info"
      );
    }
  });

  pi.registerCommand("bedrock", {
    description: "Manage Pi's AWS Bedrock provider — status, setup, reset",
    handler: async (args, ctx) => {
      const parts = (args ?? "").trim().split(/\s+/);
      const sub = parts[0] || "status";

      if (sub === "status") {
        const lines: string[] = ["## Pi Bedrock Provider Status\n"];
        const hasCreds = hasAwsCredentials();
        const region = getAwsRegion();

        lines.push(`**AWS credentials:** ${hasCreds ? "✓ found" : "✗ not found"}`);
        lines.push(`**AWS region:** ${region}`);
        lines.push(`**Bedrock endpoint:** ${bedrockBaseUrl(region)}`);

        const models = readModels();
        const providers = (models.providers as Record<string, unknown>) ?? {};
        const bedrock = providers.bedrock as Record<string, unknown> | undefined;

        if (bedrock) {
          lines.push(`\n**Provider:** ✓ registered in \`${MODELS_PATH_DISPLAY}\``);
          const ms = (bedrock.models as Array<{ id: string; name: string }>) ?? [];
          lines.push(`\n**Models (${ms.length}):**`);
          for (const m of ms) lines.push(`  - \`${m.id}\` — ${m.name}`);
          lines.push("\n**Usage:**");
          lines.push("```bash");
          lines.push("pi --provider bedrock --model us.anthropic.claude-sonnet-4-6-20250731");
          lines.push("# or via em orchestrate:");
          lines.push("AI_CLI_CMD=pi PI_PROVIDER=bedrock PI_MODEL=us.anthropic.claude-sonnet-4-6-20250731 em orchestrate <slug>");
          lines.push("```");
        } else {
          lines.push("\n**Provider:** ✗ not registered");
          if (hasCreds) {
            lines.push("  Run `/bedrock setup` to register.");
          } else {
            lines.push("  Set `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY` + `AWS_REGION`, or configure `~/.aws/credentials`, then run `/bedrock setup`.");
          }
        }

        await pi.sendUserMessage(lines.join("\n"));
        return;
      }

      if (sub === "setup") {
        if (!hasAwsCredentials()) {
          ctx.ui.notify(
            "em-bedrock: No AWS credentials found — set AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY + AWS_REGION, or configure ~/.aws/credentials",
            "warning"
          );
          return;
        }

        const region = getAwsRegion();
        const result = registerBedrockProvider(region);

        if (result === "registered") {
          ctx.ui.notify(
            `em-bedrock: Bedrock provider registered (${region})`,
            "info"
          );
          await pi.sendUserMessage(
            `## Bedrock provider registered\n\n` +
              `**Region:** ${region}\n` +
              `**Endpoint:** ${bedrockBaseUrl(region)}\n\n` +
              `**Run Pi with Bedrock:**\n` +
              "```bash\n" +
              "pi --provider bedrock --model us.anthropic.claude-sonnet-4-6-20250731\n" +
              "```\n\n" +
              `**Via em orchestrate:**\n` +
              "```bash\n" +
              "AI_CLI_CMD=pi PI_PROVIDER=bedrock PI_MODEL=us.anthropic.claude-sonnet-4-6-20250731 em orchestrate <slug>\n" +
              "```\n\n" +
              "Run `/bedrock status` to see all registered models."
          );
        } else if (result === "already-present") {
          ctx.ui.notify("em-bedrock: Bedrock provider already configured — run /bedrock reset first to reconfigure.", "info");
        } else {
          ctx.ui.notify(`em-bedrock: Failed to write ${MODELS_PATH_DISPLAY} — check file permissions.`, "error");
        }
        return;
      }

      if (sub === "reset") {
        try {
          const models = readModels();
          const providers = (models.providers as Record<string, unknown>) ?? {};
          delete providers.bedrock;
          models.providers = providers;
          writeModels(models);
          ctx.ui.notify("em-bedrock: Bedrock provider removed from models.json.", "info");
        } catch {
          ctx.ui.notify(`em-bedrock: Failed to update ${MODELS_PATH_DISPLAY}.`, "error");
        }
        return;
      }

      await pi.sendUserMessage(
        "## /bedrock usage\n\n" +
          "- `/bedrock status` — show credentials, region, and registered models\n" +
          `- \`/bedrock setup\` — register Bedrock provider in \`${MODELS_PATH_DISPLAY}\`\n` +
          "- `/bedrock reset` — remove the Bedrock provider config\n"
      );
    },
  });
}
