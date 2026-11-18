/**
 * em-designer extension
 *
 * Bridges omp-designer v5 (travisdinh fork of LePro10/omp-designer) into em-pi so UI/UX anti-slop guidance,
 * conditional design skills, plan-only approval checks, and post-turn layout /
 * screenshot validation ship directly with @em-ai/pi-skills.
 *
 * Why a bridge instead of vendoring omp-designer's 1,070-line entrypoint:
 *   1. omp-designer resolves skills/, data/ui-ux-pro-max/*.csv, and validator
 *      scripts relative to its own package root (`PACKAGE_ROOT`). Loading the
 *      installed package entry preserves its asset paths without copying 70+
 *      upstream files into em-pi or violating the 200-line module limit.
 *   2. omp v18's ConcreteExtensionAPI ignores `registerCommand` `aliases` and
 *      exposes `ctx.ui.setEditorText` rather than `ctx.editor.setText` —
 *      without this proxy, `/design*` aliases fail to register and
 *      `/designer-doctor` silently drops its report.
 *
 * Activation:
 *   - Toggle per project with `/designer` (or `/design`); set standing
 *     project aesthetic preferences with `/designer-vibe`; inspect health with
 *     `/designer-doctor`.
 *   - Force per-session mode via `OMP_DESIGNER_MODE=1|0` (or `PI_DESIGNER_MODE=1|0`).
 *   - Disable loading the extension entirely with `EM_DESIGNER=0`.
 */

import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PI_STORES, resolvePackageRoot } from "./optional-dep.ts";

interface DesignerCommandOptions {
  description: string;
  aliases?: string[];
  handler: (args: string, ctx: ExtensionCommandContext & { editor?: { setText?: (text: string) => void } }) => void | Promise<void>;
}

type DesignerFactory = (api: ExtensionAPI) => void | Promise<void>;

/**
 * omp's ConcreteExtensionAPI exposes `registerComposerShape`, while upstream
 * `@earendil-works/pi-coding-agent` does not. Checking the live API object
 * avoids guessing from `~/.omp` vs `~/.pi` directories when both exist on disk.
 */
export function isOmpHost(pi: unknown): boolean {
  return Boolean(
    pi &&
      typeof pi === "object" &&
      "registerComposerShape" in pi &&
      typeof pi.registerComposerShape === "function",
  );
}

/**
 * Resolve the host-appropriate omp-designer entrypoint:
 * - omp (`extension/index.ts`): full `session_stop` layout/slop/screenshot checks
 * - upstream pi (`extensions/designer.ts`): prompt + skill discovery + plan gate
 */
export function resolveDesignerEntry(
  ompHost: boolean,
  stores: readonly string[] = PI_STORES,
): string | null {
  const pkgRoot = resolvePackageRoot("omp-designer", stores);
  if (!pkgRoot) return null;
  const entry = ompHost
    ? join(pkgRoot, "extension", "index.ts")
    : join(pkgRoot, "extensions", "designer.ts");
  return existsSync(entry) ? entry : null;
}

/**
 * Adapt omp-designer's command registration to omp v18:
 * - fan out `options.aliases` into explicit `registerCommand` calls
 * - bridge `ctx.editor.setText` onto `ctx.ui.setEditorText` for input clearing
 *   and `pi.sendMessage` for multi-line reports (`/designer-doctor`) so reports
 *   render in the transcript instead of vanishing when `ctx.editor` is absent.
 */
export function createDesignerApiProxy(pi: ExtensionAPI): ExtensionAPI {
  const registerCommand = (name: string, options: DesignerCommandOptions): void => {
    const wrappedHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
      const existingSetText =
        "editor" in ctx &&
        ctx.editor &&
        typeof ctx.editor === "object" &&
        "setText" in ctx.editor &&
        typeof ctx.editor.setText === "function"
          ? ctx.editor.setText.bind(ctx.editor)
          : undefined;

      const clearUiEditor = () => {
        if (ctx.ui && "setEditorText" in ctx.ui && typeof ctx.ui.setEditorText === "function") {
          ctx.ui.setEditorText("");
        }
      };

      // Preserve prototype-backed ExtensionCommandContext getters/methods while attaching `.editor`.
      const bridgedCtx: ExtensionCommandContext & { editor: { setText: (text: string) => void } } =
        Object.assign(Object.create(ctx), {
          editor: {
            setText: (text: string) => {
              if (existingSetText) {
                existingSetText(text);
                return;
              }
              clearUiEditor();
              if (!text) return;
              pi.sendMessage(
                {
                  customType: "em_designer_report",
                  content: `\`\`\`text\n${text}\n\`\`\``,
                  display: true,
                },
                { triggerTurn: false },
              );
            },
          },
        });

      await options.handler(args, bridgedCtx);
    };

    pi.registerCommand(name, {
      description: options.description,
      handler: wrappedHandler,
    });

    for (const alias of options.aliases ?? []) {
      pi.registerCommand(alias, {
        description: `${options.description} (alias for /${name})`,
        handler: wrappedHandler,
      });
    }
  };

  return new Proxy(pi, {
    get(target, prop, receiver) {
      if (prop === "registerCommand") return registerCommand;
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export default async function (pi: ExtensionAPI): Promise<void> {
  if (process.env.EM_DESIGNER === "0") return;

  const entryPath = resolveDesignerEntry(isOmpHost(pi));
  if (!entryPath) {
    pi.registerCommand("designer", {
      description: "Toggle omp-designer UI/UX workflow (not installed)",
      handler: async (_args, ctx) => {
        ctx.ui.notify(
          "omp-designer not installed. Run `bun install` in em-pi or `omp install github:travisdinh/omp-designer`",
          "warning",
        );
      },
    });
    return;
  }

  try {
    const mod: unknown = await import(pathToFileURL(entryPath).href);
    if (mod && typeof mod === "object" && "default" in mod && typeof mod.default === "function") {
      const factory = mod.default as DesignerFactory; // dynamic ESM default export validated as callable above
      await factory(createDesignerApiProxy(pi));
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`em-designer: failed to load omp-designer — ${message}`);
  }
}
