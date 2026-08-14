/**
 * em-snapcompact extension
 *
 * Hooks Pi's compaction pipeline and replaces LLM-based summarisation with
 * bitmap-frame context compression via @oh-my-pi/snapcompact.
 *
 * Instead of burning tokens to summarise discarded history, the serialised
 * conversation is rasterised into dense PNG frames that vision models read
 * back directly. The pass is local, deterministic, and has no API cost.
 *
 * Activation:
 *   - Requires @oh-my-pi/snapcompact to be installed (peer dep).
 *   - Works automatically when present; logs a warning and skips when absent.
 *   - Respects the EM_SNAPCOMPACT=0 env var to opt out per-session.
 *
 * Provider-aware shape selection (from snapcompact's SQuAD evals):
 *   - Anthropic → 11on16-bw (extra letter-spacing, high-res for Opus 4.7+)
 *   - Google    → 8on22-bw @2048 (extra line-spacing; fixed Gemini image budget)
 *   - OpenAI    → 8on22-bw
 *   - Unknown   → Anthropic shape (conservative fallback)
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
// Private pi API used below: onBeforeCompact and currentModel are not in the
// public 0.83 ExtensionAPI surface but exist at runtime. Cast via unknown.
type PiPrivate = { onBeforeCompact?: (fn: (p: unknown) => unknown) => void; currentModel?: { api?: string; id?: string } };

const DISABLED = process.env.EM_SNAPCOMPACT === "0";

export default function (pi: ExtensionAPI) {
  if (DISABLED) return;

  let snapcompact: typeof import("@oh-my-pi/snapcompact") | null = null;

  // Lazy-load snapcompact — don't crash the extension if it isn't installed.
  async function loadSnapcompact(): Promise<typeof import("@oh-my-pi/snapcompact") | null> {
    if (snapcompact !== null) return snapcompact;
    try {
      snapcompact = await import("@oh-my-pi/snapcompact");
      return snapcompact;
    } catch {
      return null;
    }
  }

  // Hook compaction if the Pi extension API exposes it.
  // Pi's compaction hook (onBeforeCompact) receives a preparation object and
  // must return { summary, preserveData } or undefined to fall back.
  // Hook compaction if the Pi extension API exposes it (private runtime hook).
  const piPrivate = pi as unknown as PiPrivate;
  if (typeof piPrivate.onBeforeCompact === "function") {
    piPrivate.onBeforeCompact(async (preparation: unknown) => {
      const sc = await loadSnapcompact();
      if (!sc) return undefined;
      // compact() and frames() are runtime APIs from snapcompact not yet in
      // the published .d.ts; access via unknown to preserve behaviour.
      const scAny = sc as unknown as Record<string, (...a: unknown[]) => unknown>;
      try {
        const prep = preparation as { model?: { api?: string; id?: string } };
        const result = await scAny["compact"]?.(preparation, { model: prep.model });
        const frameCount = scAny["frames"]
          ? scAny["frames"](JSON.stringify((prep as Record<string, unknown>)["messages"]), { model: prep.model })
          : "?";
        console.log(`em-snapcompact: ${String(frameCount)} frame(s) rendered, replacing LLM summarisation`);
        return result;
      } catch (err) {
        console.error(`em-snapcompact: compaction failed, falling back — ${String(err)}`);
        return undefined;
      }
    });
  }

  // Surface available status via /snapcompact command
  pi.registerCommand("snapcompact", {
    description: "Show snapcompact status and frame shape for the current model",
    handler: async (_args, ctx) => {
      const sc = await loadSnapcompact();
      if (!sc) {
        ctx.ui.notify(
          "snapcompact not installed. Run: pi install npm:@oh-my-pi/snapcompact -g",
          "warning"
        );
        return;
      }

      const lines: string[] = ["## em Snapcompact Status\n"];
      lines.push("**Status:** active — LLM summarisation replaced with bitmap frames");

      if (sc.resolveShape) {
        const currentModel = (pi as unknown as PiPrivate).currentModel;
        if (currentModel) {
          try {
            const shape = sc.resolveShape(currentModel);
            lines.push(`\n**Current model shape:**`);
            lines.push(`  Frame size:   ${shape.frameSize}px`);
            lines.push(`  Cell:         ${shape.cellWidth}×${shape.cellHeight}px`);
            lines.push(`  Font:         ${shape.font}`);
            lines.push(`  Ink:          ${shape.variant}`);
            lines.push(`  Token est:    ${shape.frameTokenEstimate} tokens/frame`);
          } catch {
            lines.push("\n**Shape:** (model not resolved yet)");
          }
        }
      }

      lines.push(
        "\n**Disable:** set `EM_SNAPCOMPACT=0` before starting Pi to fall back to LLM summarisation."
      );

      await pi.sendUserMessage(lines.join("\n"));
    },
  });
}
