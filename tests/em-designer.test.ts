import { afterEach, describe, expect, test } from "bun:test";
import type { ExtensionAPI, ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import emDesigner, {
  createDesignerApiProxy,
  isOmpHost,
  resolveDesignerEntry,
} from "../extensions/em-designer.ts";
import { isInstalled, resolveStoreEntry } from "../extensions/optional-dep.ts";

const tempDirs: string[] = [];

function makeTempStore(): string {
  const dir = mkdtempSync(join(tmpdir(), "em-designer-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  delete process.env.EM_DESIGNER;
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("isOmpHost", () => {
  test("detects omp ConcreteExtensionAPI via registerComposerShape", () => {
    expect(isOmpHost({ registerComposerShape: () => {} })).toBe(true);
    expect(isOmpHost({ registerCommand: () => {}, on: () => {} })).toBe(false);
    expect(isOmpHost(null)).toBe(false);
  });
});

describe("resolveDesignerEntry & optional-dep extension manifest resolution", () => {
  test("selects omp vs pi entrypoint from an isolated store", () => {
    const store = makeTempStore();
    const pkgDir = join(store, "omp-designer");
    mkdirSync(join(pkgDir, "extension"), { recursive: true });
    mkdirSync(join(pkgDir, "extensions"), { recursive: true });
    writeFileSync(
      join(pkgDir, "package.json"),
      JSON.stringify({
        name: "omp-designer",
        omp: { extensions: ["./extension/index.ts"] },
        pi: { extensions: ["./extensions"] },
      }),
    );
    const ompEntry = join(pkgDir, "extension", "index.ts");
    const piEntry = join(pkgDir, "extensions", "designer.ts");
    writeFileSync(ompEntry, "export default function () {}\n");
    writeFileSync(piEntry, "export default function () {}\n");

    expect(resolveDesignerEntry(true, [store])).toBe(ompEntry);
    expect(resolveDesignerEntry(false, [store])).toBe(piEntry);
    expect(resolveStoreEntry(store, "omp-designer")).toBe(ompEntry);
  });

  test("resolves directory-based pi.extensions and scoped @runkids/figlens without side-effect imports", async () => {
    const store = makeTempStore();
    const pkgDir = join(store, "pi-only-ext");
    mkdirSync(join(pkgDir, "extensions"), { recursive: true });
    writeFileSync(join(pkgDir, "package.json"), JSON.stringify({ name: "pi-only-ext", pi: { extensions: ["./extensions"] } }));
    const entry = join(pkgDir, "extensions", "plugin.ts");
    writeFileSync(entry, "export default function () {}\n");

    const figlensDir = join(store, "@runkids", "figlens");
    mkdirSync(join(figlensDir, "opencode"), { recursive: true });
    writeFileSync(join(figlensDir, "package.json"), JSON.stringify({ name: "@runkids/figlens", exports: { ".": "./opencode/index.mjs" }, omp: { extensions: ["./omp/index.ts"] } }));
    writeFileSync(join(figlensDir, "opencode", "index.mjs"), "import '@opencode/plugin';\n");

    expect(resolveStoreEntry(store, "pi-only-ext")).toBe(entry);
    expect(await isInstalled("pi-only-ext", [store])).toBe(true);
    expect(await isInstalled("@runkids/figlens", [store])).toBe(true);
    expect(await isInstalled("missing-ext", [store])).toBe(false);
  });

  test("resolves installed omp-designer v5 package with all 5 conditional skills present", () => {
    const ompEntry = resolveDesignerEntry(true);
    const piEntry = resolveDesignerEntry(false);
    expect(ompEntry).not.toBeNull();
    expect(piEntry).not.toBeNull();

    const pkgRoot = dirname(dirname(ompEntry!));
    const expected = ["designer-master.md", "design-md.md", "expression.md", "animate.md", "review-skill.md"];
    for (const skill of expected) {
      expect(existsSync(join(pkgRoot, "skills", skill))).toBe(true);
    }
  });
});

interface RecordedCommand {
  description?: string;
  handler: (args: string, ctx: ExtensionCommandContext) => Promise<void> | void;
}

function makeFakeApi() {
  const commands: Record<string, RecordedCommand> = {};
  const messages: Array<{ payload: { content?: string }; options: unknown }> = [];
  const handlers: Record<string, number> = {};

  const api = {
    registerComposerShape: () => {},
    registerCommand(name: string, options: RecordedCommand) {
      commands[name] = options;
    },
    sendMessage(payload: { content?: string }, options?: unknown) {
      messages.push({ payload, options });
    },
    on(event: string) {
      handlers[event] = (handlers[event] ?? 0) + 1;
    },
  } as unknown as ExtensionAPI;

  return { api, commands, messages, handlers };
}

describe("createDesignerApiProxy", () => {
  test("registers command aliases and bridges ctx.editor.setText to omp v18 UI/messages", async () => {
    const { api, commands, messages } = makeFakeApi();
    const proxy = createDesignerApiProxy(api);

    const registerWithAliases = proxy.registerCommand as unknown as (
      name: string,
      opts: {
        description: string;
        aliases?: string[];
        handler: (args: string, ctx: { editor?: { setText?: (t: string) => void } }) => void;
      },
    ) => void;

    registerWithAliases("designer-doctor", {
      description: "Doctor check",
      aliases: ["design-doctor"],
      handler: (args, ctx) => {
        ctx.editor?.setText?.(args === "clear" ? "" : "Designer doctor v5\nAll checks ok");
      },
    });

    expect(Object.keys(commands).sort()).toEqual(["design-doctor", "designer-doctor"]);

    const editorClears: string[] = [];
    const ompCtx = {
      cwd: process.cwd(),
      ui: {
        setEditorText: (t: string) => editorClears.push(t),
        notify: () => {},
      },
    } as unknown as ExtensionCommandContext;

    await commands["designer-doctor"]!.handler("clear", ompCtx);
    expect(editorClears).toEqual([""]);
    expect(messages).toHaveLength(0);

    await commands["design-doctor"]!.handler("report", ompCtx);
    expect(editorClears).toEqual(["", ""]);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.options).toEqual({ triggerTurn: false });
  });

  test("respects EM_DESIGNER=0 opt-out without registering commands or hooks", async () => {
    process.env.EM_DESIGNER = "0";
    const { api, commands, handlers } = makeFakeApi();
    await emDesigner(api);
    expect(Object.keys(commands)).toHaveLength(0);
    expect(Object.keys(handlers)).toHaveLength(0);
  });

  test("loads real omp-designer v5, registers commands + aliases + hooks, and emits healthy doctor report", async () => {
    const { api, commands, messages, handlers } = makeFakeApi();
    await emDesigner(api);

    expect(Object.keys(commands).sort()).toEqual([
      "design", "design-doctor", "design-vibe", "designer", "designer-doctor", "designer-vibe",
    ]);
    expect(handlers["resources_discover"]).toBe(1);
    expect(handlers["before_agent_start"]).toBe(1);
    expect(handlers["session_stop"]).toBe(1);

    const ompCtx = {
      cwd: process.cwd(),
      ui: { setEditorText: () => {}, notify: () => {} },
    } as unknown as ExtensionCommandContext;

    await commands["design-doctor"]!.handler("", ompCtx);
    expect(messages).toHaveLength(1);
    const report = messages[0]?.payload.content ?? "";
    for (const marker of ["Designer doctor v5", "designer-master: present", "review-skill: present", "Quality validator: present", "Layout validator: present"]) {
      expect(report).toContain(marker);
    }
  });
});
