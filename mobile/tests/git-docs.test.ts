import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_DOC_BYTES, MAX_PAGE_BYTES, listDocs, readDoc } from "../git-docs.ts";

let dir = "", outside = "";
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_SYSTEM };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
const sh = (...args: string[]) => {
  const p = Bun.spawnSync(["git", "-C", dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
  if (p.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
};
const put = (name: string, text: string) => {
  mkdirSync(join(dir, name, ".."), { recursive: true });
  writeFileSync(join(dir, name), text);
};

beforeAll(() => {
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  process.env.GIT_CONFIG_SYSTEM = "/dev/null";
  dir = mkdtempSync(join(tmpdir(), "empi-docs-"));
  outside = mkdtempSync(join(tmpdir(), "empi-docs-out-"));
  writeFileSync(join(outside, "secret.md"), "top secret\n");
  sh("init", "-q", "-b", "main");
  sh("config", "user.email", "t@example.com");
  sh("config", "user.name", "t");
  put("README.md", "# Title\n\n| a | b |\n|---|---|\n| 1 | 2 |\n");
  put("docs/guide.md", "guide\n");
  put("docs/notes.txt", "not markdown\n");
  put("CHANGES.markdown", "changes\n");
  put(".gitignore", "ignored/\n");
  put("ignored/skip.md", "ignored\n");
  put("big.md", "x".repeat(MAX_DOC_BYTES + 500));
  put("docs/flow.html", '<!DOCTYPE html><html><head><meta name="generator" content="archify 3.3.5"></head><body>d</body></html>');
  put("index.html", "<!DOCTYPE html><html><head><title>app</title></head></html>");
  put("docs/huge.html", `<meta name="generator" content="archify 3.3.5">${"x".repeat(MAX_PAGE_BYTES)}`);
  symlinkSync(join(outside, "secret.md"), join(dir, "link.md"));
  sh("add", "-A");
  sh("commit", "-q", "-m", "first");
  put("fresh.md", "new, not yet added\n");
});
afterAll(() => {
  restore("GIT_CONFIG_GLOBAL", saved.global);
  restore("GIT_CONFIG_SYSTEM", saved.system);
  rmSync(dir, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

describe("a project's Markdown files", () => {
  test("lists tracked and new files, top folder first, and leaves out ignored ones and other file types", async () => {
    const docs = await listDocs(dir);
    expect(docs.slice(0, 5)).toEqual(["big.md", "CHANGES.markdown", "fresh.md", "link.md", "README.md"]);
    expect(docs).toContain("docs/guide.md");
    expect(docs).not.toContain("ignored/skip.md");
    expect(docs).not.toContain("docs/notes.txt");
  });

  test("an html file is listed only when archify made it, and is read whole or refused", async () => {
    const docs = await listDocs(dir);
    expect(docs).toContain("docs/flow.html");
    expect(docs).not.toContain("index.html");
    expect(await readDoc(dir, "docs/flow.html")).toMatchObject({ ok: true, truncated: false, text: expect.stringContaining("<body>d</body>") });
    expect(await readDoc(dir, "docs/huge.html")).toMatchObject({ ok: false, status: 413 });
    expect(await readDoc(dir, "index.html")).toMatchObject({ ok: false, status: 404 });
  });

  test("reads a listed file, including one not yet added", async () => {
    expect(await readDoc(dir, "README.md")).toMatchObject({ ok: true, truncated: false });
    expect(await readDoc(dir, "fresh.md")).toEqual({ ok: true, text: "new, not yet added\n", truncated: false });
    expect(await readDoc(dir, "docs/guide.md")).toMatchObject({ text: "guide\n" });
  });

  test("a long file is cut at 200 KB and says so", async () => {
    const d = await readDoc(dir, "big.md");
    expect(d).toMatchObject({ ok: true, truncated: true });
    expect(d.ok && d.text.length).toBe(MAX_DOC_BYTES);
  });

  test("only listed paths: a path outside, a non-Markdown file, an ignored file and a symlink out of the project are refused", async () => {
    for (const p of ["../x.md", "/etc/hostname", "docs/notes.txt", "ignored/skip.md", "nope.md", "link.md", ""]) {
      expect(await readDoc(dir, p)).toMatchObject({ ok: false });
    }
    expect(JSON.stringify(await readDoc(dir, "link.md"))).not.toContain("secret");
  });
});
