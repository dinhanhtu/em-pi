import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Rename built-in anthropic model display names to append "(via Claude)" so
// the status bar distinguishes direct Claude Max/Pro from Bedrock and LiteLLM.
// modelOverrides patches the built-in catalog in-place; no baseUrl/auth needed.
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
};

export default function (pi: ExtensionAPI) {
  const modelOverrides = Object.fromEntries(
    Object.entries(NAME_OVERRIDES).map(([id, name]) => [id, { name }])
  );
  pi.registerProvider("anthropic", { modelOverrides });
}
