import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";

// omp installs to ~/.omp/agent/; fall back to ~/.pi/agent/ for legacy pi installs
const MODELS_PATH = existsSync(join(homedir(), ".omp", "agent", "models.json"))
  ? join(homedir(), ".omp", "agent", "models.json")
  : join(homedir(), ".pi", "agent", "models.json");

// Anthropic model id -> display-name override. Written into models.json's
// `providers.anthropic.modelOverrides` (name-only patch of the built-in
// catalog) so the status bar reads "(via Claude)" for direct Claude Max/Pro,
// distinct from Bedrock/LiteLLM. registerProvider() can't do this: its
// runtime validator demands baseUrl+apiKey/oauth for any "models" array,
// and its ProviderConfig type has no modelOverrides field — only the
// models.json file schema does.
const NAME_OVERRIDES: Record<string, string> = {
  "claude-3-5-sonnet-20240620": "Claude Sonnet 3.5 (via Claude)",
  "claude-3-5-sonnet-20241022": "Claude Sonnet 3.5 v2 (via Claude)",
  "claude-3-7-sonnet-20250219": "Claude Sonnet 3.7 (via Claude)",
  "claude-3-haiku-20240307": "Claude Haiku 3 (via Claude)",
  "claude-3-opus-20240229": "Claude Opus 3 (via Claude)",
  "claude-3-sonnet-20240229": "Claude Sonnet 3 (via Claude)",
  "claude-fable-5": "Claude Fable 5 (via Claude)",
  "claude-haiku-4-5": "Claude Haiku 4.5 (via Claude)",
  "claude-haiku-4-5-20251001": "Claude Haiku 4.5 (via Claude)",
  "claude-mythos-5": "Claude Mythos 5 (via Claude)",
  "claude-opus-4-0": "Claude Opus 4 (via Claude)",
  "claude-opus-4-1": "Claude Opus 4.1 (via Claude)",
  "claude-opus-4-1-20250805": "Claude 4.1 Opus (via Claude)",
  "claude-opus-4-20250514": "Claude 4 Opus (via Claude)",
  "claude-opus-4-5": "Claude Opus 4.5 (via Claude)",
  "claude-opus-4-5-20251101": "Claude Opus 4.5 (via Claude)",
  "claude-opus-4-6": "Claude Opus 4.6 (via Claude)",
  "claude-opus-4-7": "Claude Opus 4.7 (via Claude)",
  "claude-opus-4-8": "Claude Opus 4.8 (via Claude)",
  "claude-opus-5": "Claude Opus 5 (via Claude)",
  "claude-sonnet-4-0": "Claude Sonnet 4 (via Claude)",
  "claude-sonnet-4-20250514": "Claude 4 Sonnet (via Claude)",
  "claude-sonnet-4-5": "Claude Sonnet 4.5 (via Claude)",
  "claude-sonnet-4-5-20250929": "Claude Sonnet 4.5 (via Claude)",
  "claude-sonnet-4-6": "Claude Sonnet 4.6 (via Claude)",
  "claude-sonnet-5": "Claude Sonnet 5 (via Claude)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (via Claude)",
};

function readModels(): Record<string, any> {
  try {
    return JSON.parse(readFileSync(MODELS_PATH, "utf-8"));
  } catch {
    return {};
  }
}

function writeModels(models: Record<string, any>) {
  writeFileSync(MODELS_PATH, JSON.stringify(models, null, 4));
}

/** Merge NAME_OVERRIDES into providers.anthropic.modelOverrides. Returns true if the file changed. */
function ensureAnthropicOverrides(): boolean {
  const models = readModels();
  const providers = (models.providers ??= {});
  const anthropic = (providers.anthropic ??= {});
  const overrides = (anthropic.modelOverrides ??= {});
  let changed = false;
  for (const [id, name] of Object.entries(NAME_OVERRIDES)) {
    if (overrides[id]?.name !== name) {
      overrides[id] = { ...overrides[id], name };
      changed = true;
    }
  }
  if (changed) writeModels(models);
  return changed;
}

export default function (pi: ExtensionAPI) {
  pi.on("session_start", async (_event, ctx) => {
    if (ensureAnthropicOverrides()) {
      ctx.ui.notify("em-claude: Claude model names updated — restart omp to apply", "info");
    }
  });
}
