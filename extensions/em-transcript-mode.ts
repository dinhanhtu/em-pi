/**
 * /transcript — omp's screen as the phone's transcript view (mobile/web Transcript): your messages and the agent's in
 * full, each tool call folded to one line, edits and writes still as diffs, a failed call open. The app-owned screen
 * (`tui.screen: fullscreen`) gives it the phone's Search (Alt+/), Top (Ctrl+Home) and Copy (Alt+C).
 *
 * Both settings are runtime overrides, never written to the user's config, and `/transcript off` releases them, so
 * a restart or an `off` leaves omp as the user configured it. Ctrl+O still opens any folded call.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

type Answer = "full" | "compact" | undefined;

/** Folded rows are the point of the mode; only what the phone also shows open stays open. */
export function present(block: { type: string; toolName?: string; isError?: boolean }): Answer {
  if (block.type !== "toolCall") return undefined;
  if (block.isError) return "full";
  return block.toolName === "edit" || block.toolName === "write" ? "full" : "compact";
}

interface Handle {
  override(scope: unknown, value: unknown): void;
  clearOverride(scope: unknown): void;
}

// The two overrides that make the mode: presenters are asked only while the first is on.
const SETTINGS: Array<[id: string, value: unknown]> = [
  ["extensionRenderers.transcriptPresenters", true],
  ["tui.screen", "fullscreen"],
];

export default function transcriptMode(pi: ExtensionAPI): void {
  const host = pi as unknown as {
    registerTranscriptPresenter?: (fn: typeof present) => void;
    pi?: { settings: unknown };
  };
  if (typeof host.registerTranscriptPresenter !== "function") return; // pi has no transcript presenters

  let on = false;
  host.registerTranscriptPresenter((block) => (on ? present(block) : undefined));

  // Resolved on use: the registry subpath exists only inside omp.
  const handles = async (): Promise<Handle[]> => {
    // @ts-expect-error host-only module: omp resolves a literal specifier, and there are no types for it here
    const { lookup } = (await import("@oh-my-pi/pi-coding-agent/config/registry")) as {
      lookup(id: string): Handle | undefined;
    };
    return SETTINGS.map(([id]) => {
      const h = lookup(id);
      if (!h) throw new Error(`omp has no setting ${id}`);
      return h;
    });
  };

  pi.registerCommand("transcript", {
    description: "Show this session like the phone's transcript: folded tool calls, diffs, search. /transcript off to leave",
    handler: async (args, ctx) => {
      const arg = args.trim().toLowerCase();
      if (arg !== "" && arg !== "on" && arg !== "off") {
        ctx.ui.notify("Usage: /transcript [on|off]", "warning");
        return;
      }
      const want = arg === "" ? !on : arg === "on";
      try {
        const hs = await handles();
        const scope = host.pi?.settings;
        hs.forEach((h, i) => (want ? h.override(scope, SETTINGS[i]![1]) : h.clearOverride(scope)));
      } catch (e) {
        ctx.ui.notify(`/transcript needs omp: ${(e as Error).message}`, "error");
        return;
      }
      on = want;
      ctx.ui.notify(
        on ? "Transcript mode on: tool calls folded, Alt+/ search, Alt+C copy, Ctrl+O opens a call. /transcript off leaves." : "Transcript mode off.",
        "info",
      );
    },
  });
}
