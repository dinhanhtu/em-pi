import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { externalEdit } from "../tui/external-edit.ts";

const saved = { VISUAL: process.env.VISUAL, EDITOR: process.env.EDITOR };
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
});

/** An "editor" that is a script, so no terminal is needed. */
const editor = (body: string): string => {
  const f = join(mkdtempSync(join(tmpdir(), "fake-editor-")), "ed.sh");
  writeFileSync(f, `#!/bin/sh\n${body}\n`);
  chmodSync(f, 0o755);
  return f;
};
const none = { before() {}, after() {} };

describe("the person's own editor", () => {
  test("gets the text in a file with the name given, what it leaves there comes back, and the terminal is handed over and returned around it", async () => {
    process.env.VISUAL = editor('case "$1" in */daily.yml) printf "%s+edited" "$(cat "$1")" > "$1";; *) exit 9;; esac');
    const steps: string[] = [];
    const out = await externalEdit("name: daily", "daily.yml", { before: () => steps.push("before"), after: () => steps.push("after") });
    expect(out).toBe("name: daily+edited");
    expect(steps).toEqual(["before", "after"]);
  });

  test("VISUAL wins over EDITOR, and options in it reach the editor before the file", async () => {
    process.env.EDITOR = "false";
    process.env.VISUAL = `${editor('printf "%s:%s" "$1" "$(cat "$2")" > "$2"')} --wait`;
    expect(await externalEdit("t", "a.yml", none)).toBe("--wait:t");
  });

  test("an editor that fails is an error, the terminal is still returned, and the private directory is gone", async () => {
    const record = join(mkdtempSync(join(tmpdir(), "fake-editor-")), "path");
    process.env.VISUAL = editor(`echo "$1" > ${record}; exit 3`);
    let after = false;
    await expect(externalEdit("t", "a.yml", { before() {}, after: () => (after = true) })).rejects.toThrow("stopped with code 3");
    expect(after).toBe(true);
    expect(existsSync(dirname(readFileSync(record, "utf8").trim()))).toBe(false);
  });
});
