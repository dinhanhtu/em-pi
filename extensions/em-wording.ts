/**
 * Inline wording rewrite for the em-pi / omp prompt editor via the local `wording` CLI
 * (`~/Develop/wording/companion/wording-cli.mjs`, backed by reply-helper POST /complete).
 * Keeps prompts, model config, and helper auth in one place across browser and TUI.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const DEFAULT_TONE = "neutral";
const TONES = ["neutral", "professional", "simple", "casual", "formal", "meeting", "concise", "friendly", "academic"];

function resolveWordingBin(): string {
  if (process.env.WORDING_BIN) return process.env.WORDING_BIN;
  const local = path.join(os.homedir(), ".local", "bin", "wording");
  return fs.existsSync(local) ? local : "wording";
}

function runWordingCli(text: string, tone: string): Promise<string> {
  const bin = resolveWordingBin();
  return new Promise((resolve, reject) => {
    const child = execFile(bin, ["--rewrite", "--tone", tone], { timeout: 25_000, maxBuffer: 512 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const msg = (stderr || "").trim() || err.message;
        reject(new Error(msg));
        return;
      }
      resolve(stdout.replace(/\r?\n$/, ""));
    });
    child.stdin?.end(text);
  });
}

async function rewriteEditor(ctx: ExtensionContext, tone: string): Promise<void> {
  if (!ctx.hasUI) return;
  const before = ctx.ui.getEditorText();
  if (!before.trim()) {
    ctx.ui.notify("wording: editor is empty", "warning");
    return;
  }
  ctx.ui.setStatus("wording", "wording…");
  try {
    const after = await runWordingCli(before, tone);
    // Avoid clobbering newer typing if the user edited the draft while waiting for the model.
    if (ctx.ui.getEditorText() !== before) {
      ctx.ui.notify("wording: draft changed while waiting, skipped overwrite", "warning");
      return;
    }
    if (after && after !== before) {
      ctx.ui.setEditorText(after);
      ctx.ui.notify(`wording: rewritten (${tone})`, "info");
    } else {
      ctx.ui.notify("wording: no changes suggested", "info");
    }
  } catch (err) {
    ctx.ui.notify(`wording: ${err instanceof Error ? err.message : String(err)}`, "error");
  } finally {
    ctx.ui.setStatus("wording", undefined);
  }
}

export default function wordingExtension(pi: ExtensionAPI): void {
  pi.registerShortcut("alt+w", {
    description: "Rewrite current editor draft with wording CLI",
    handler: (ctx) => rewriteEditor(ctx, DEFAULT_TONE),
  });

  pi.registerCommand("wording", {
    description: "Rewrite current editor draft: /wording [tone]",
    getArgumentCompletions: (prefix) =>
      TONES.filter((t) => t.startsWith(prefix.trim().toLowerCase())).map((t) => ({ value: t, label: t })),
    handler: async (args, ctx) => {
      const requested = args.trim().toLowerCase() || DEFAULT_TONE;
      if (!TONES.includes(requested)) {
        ctx.ui.notify(`Usage: /wording [${TONES.join(" | ")}]`, "warning");
        return;
      }
      await rewriteEditor(ctx, requested);
    },
  });
}
