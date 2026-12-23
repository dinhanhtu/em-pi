import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { docLines, docPath, docsLines, startDocs } from "../tui/git-docs.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const repo: GitRepo = { root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: null, ahead: 0, behind: 0, files: [], remotes: [] };

describe("the document list", () => {
  test("diagram pages are set aside and counted, and the cursor stays on the same file when the list is read again", () => {
    const first = startDocs(["README.md", "docs/a.md", "docs/map.html", "docs/b.markdown"]);
    expect(first).toEqual({ docs: ["README.md", "docs/a.md", "docs/b.markdown"], pages: 1, sel: 0 });
    const again = startDocs(["docs/new.md", "README.md", "docs/b.markdown"], { docs: first.docs, sel: 2 });
    expect(again.sel).toBe(2);
    expect(startDocs(["x.md"], { docs: first.docs, sel: 2 }).sel).toBe(0); // the file is gone
  });

  test("a row is a file with its folder before it; only the cursor row is marked, and the note says how many pages stay on the phone", () => {
    const s = { ...startDocs(["README.md", "docs/a.md", "a.html", "b.html"]), sel: 1, doc: null };
    const rows = docsLines(s, 10, 60).map((l) => plain(l).trimEnd());
    expect(rows[0]).toBe("  README.md");
    expect(rows[1]).toBe("▎ docs/a.md");
    expect(rows[2]).toBe("  2 diagram pages open on the phone.");
    expect(plain(docsLines({ ...startDocs(["a.html"]), doc: null }, 10, 60).join("|"))).toBe("  No Markdown files in this project.|  1 diagram page open on the phone.");
  });

  test("the path of a document is encoded", () => {
    expect(docPath("rx:a1", "docs/my file&x.md")).toBe("/api/panes/rx%3Aa1/git/doc?path=docs%2Fmy%20file%26x.md");
  });
});

describe("a document's lines", () => {
  test("Markdown is formatted, a cut file says so, and an empty one is not a blank screen", () => {
    expect(docLines({ text: "# Title\n\n- one\n", truncated: false }, 40).map(plain)).toContain("- one".replace("- ", "• "));
    expect(plain(docLines({ text: "text", truncated: true }, 40).at(-1)!)).toContain("cut here");
    expect(docLines({ text: "  \n", truncated: false }, 40).map(plain)).toEqual(["This file is empty."]);
  });
});

describe("d on an open pane's Git screen", () => {
  function setup() {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo };
      if (path.endsWith("/git/docs")) return { docs: ["README.md", "docs/guide.md", "docs/map.html"] };
      if (path.includes("/git/doc?path=docs%2Fguide.md")) return { text: "# Guide\n\nRead **this**.\n", truncated: false };
      if (path.includes("/git/doc?")) return { text: "# Readme\n", truncated: false };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, calls, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("it lists the Markdown files, Enter reads the chosen one formatted, q goes back one level at a time", async () => {
    const { app, calls, press } = setup();
    await app.poll();
    await press("enter", "b");
    expect(screen(app)).toContain("d docs");
    await press("d");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/docs");
    expect(screen(app)).toContain("docs (2)");
    expect(screen(app)).toContain("1 diagram page open on the phone");
    await press("down", "enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/doc?path=docs%2Fguide.md");
    expect(screen(app)).toContain("docs/guide.md");
    expect(screen(app)).toContain("Read this.");
    expect(screen(app)).not.toContain("**");
    await press("q");
    expect(app.mode.k).toBe("docs");
    expect(screen(app)).toContain("Enter read");
    await press("q");
    expect(app.mode.k).toBe("git");
  });
});
