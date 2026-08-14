import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

// Patterns that indicate secrets in file content
const SECRET_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "Private key (PEM)", pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/ },
  { name: "AWS access key", pattern: /(?:^|[^A-Z0-9])(AKIA|ASIA|AROA|AIDA)[A-Z0-9]{16}(?:[^A-Z0-9]|$)/ },
  { name: "AWS secret key", pattern: /(?:aws[_\-.]?secret[_\-.]?(?:access[_\-.]?)?key\s*[=:]\s*)['"]?[A-Za-z0-9/+=]{40}['"]?/i },
  { name: "Generic API key assignment", pattern: /(?:api[_\-.]?key|apikey|api[_\-.]?secret|auth[_\-.]?token|access[_\-.]?token|secret[_\-.]?key)\s*[=:]\s*['"][A-Za-z0-9_\-./+=]{16,}['"]/i },
  { name: "GitHub token", pattern: /gh[pousr]_[A-Za-z0-9]{36,}/ },
  { name: "Anthropic API key", pattern: /sk-ant-[A-Za-z0-9\-_]{32,}/ },
  { name: "OpenAI API key", pattern: /sk-(?:proj-)?[A-Za-z0-9]{32,}/ },
  { name: "Google API key", pattern: /AIza[0-9A-Za-z\-_]{35}/ },
  { name: "Stripe key", pattern: /(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{24,}/ },
  { name: "Slack token", pattern: /xox[baprs]-[A-Za-z0-9\-]{10,}/ },
  { name: "Database URL with password", pattern: /(?:postgres|mysql|mongodb|redis):\/\/[^:]+:[^@]{6,}@/ },
];

// Files that are almost certainly safe to write secrets to (encrypted stores, etc.)
const SAFE_PATHS = /\.(gpg|age|enc|vault|asc)$|\/\.env\.vault$|\/\.sops\./i;

// Files that should never have secrets written to them
const SENSITIVE_PATHS = /\.env(?:\.[^/]+)?$|\.(pem|key|p12|pfx|jks)$|secrets?\./i;

function detectSecrets(content: string): string[] {
  const hits: string[] = [];
  for (const { name, pattern } of SECRET_PATTERNS) {
    if (pattern.test(content)) hits.push(name);
  }
  return hits;
}

export default function emSecretGuard(pi: ExtensionAPI): void {
  pi.on("tool_call", async (event, ctx) => {
    if (event.toolName !== "write" && event.toolName !== "edit") return;

    const input = event.input as Record<string, unknown>;
    const path = String(input["file_path"] ?? input["path"] ?? "");
    const content = String(
      input["content"] ?? input["new_string"] ?? input["new_content"] ?? ""
    );

    if (!content || SAFE_PATHS.test(path)) return;

    const hits = detectSecrets(content);
    if (hits.length === 0) return;

    const isSensitivePath = SENSITIVE_PATHS.test(path);
    const hitList = hits.join(", ");
    const msg = `Possible secret(s) detected in content to be written to ${path || "(unknown path)"}:\n  ${hitList}\n\nThis may be intentional (e.g. writing a .env template or encrypted store), but verify before proceeding.`;

    // Sensitive path (like .env) + secrets = always confirm
    if (isSensitivePath || hits.length > 1) {
      if (ctx.hasUI) {
        const ok = await ctx.ui.confirm("Write file with secrets?", msg + "\n\nProceed?");
        if (!ok) return { block: true, reason: `Blocked by user: secret content (${hitList}) not written.` };
      } else {
        // Headless: block to be safe
        return { block: true, reason: `Blocked: file write contains possible secret(s) (${hitList}). Review content and confirm interactively.` };
      }
    } else {
      // Single hit in a non-sensitive path: notify only (don't block)
      ctx.ui?.notify(`⚠ Secret pattern detected before write (${hitList}): ${path}`, "warning");
    }
  });
}
