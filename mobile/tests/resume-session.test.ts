import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hideRex } from "./no-rex.ts";
import { resumeCommand, resumeSession } from "../resume-session.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "resume-"));
const SESSION = `emtest-resume-${process.pid}`;
const ID = "11111111-2222-4333-8444-555555555555";
const GONE = "11111111-2222-4333-8444-666666666666";
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const header = (id: string, cwd: string) => JSON.stringify({ type: "session", id, cwd, title: "t" }) + "\n";
const saved = process.env.OMP_SESSIONS_DIR;

let restorePath = (): void => {};
beforeAll(() => {
  restorePath = hideRex();
  mkdirSync(join(root, "sessions", "p"), { recursive: true });
  mkdirSync(join(root, "work dir"));
  mkdirSync(join(root, "bin"));
  writeFileSync(join(root, "sessions", "p", `2026-01-01_${ID}.jsonl`), header(ID, join(root, "work dir")));
  writeFileSync(join(root, "sessions", "p", `2026-01-02_${GONE}.jsonl`), header(GONE, join(root, "deleted")));
  writeFileSync(join(root, "bin", "omp"), `#!/bin/sh\nprintf '%s\\n' "$PWD" "$@" > ${JSON.stringify(join(root, "out.txt"))}\n`);
  chmodSync(join(root, "bin", "omp"), 0o755);
  process.env.OMP_SESSIONS_DIR = join(root, "sessions");
  if (hasTmux) {
    sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "80", "-y", "20", "-c", tmpdir(), "bash --norc -i"]);
    // New windows read this rc instead of the user's, which would find the real omp.
    writeFileSync(join(root, "rc"), `PATH=${JSON.stringify(join(root, "bin"))}:$PATH\n`);
    sh(["tmux", "set-option", "-t", SESSION, "default-command", `bash --rcfile ${join(root, "rc")} -i`]);
  }
});
afterAll(() => {
  restorePath();
  if (saved === undefined) delete process.env.OMP_SESSIONS_DIR;
  else process.env.OMP_SESSIONS_DIR = saved;
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

describe("resumeCommand", () => {
  test("each agent is started on the session it is given, a path with spaces quoted", () => {
    expect(resumeCommand("claude", ID)).toBe(`claude --dangerously-skip-permissions --resume ${ID}`);
    expect(resumeCommand("agy", ID)).toBe(`agy --dangerously-skip-permissions --conversation ${ID}`);
    expect(resumeCommand("omp", ID, "/a b/c.jsonl")).toBe("omp --approval-mode=yolo --resume '/a b/c.jsonl'");
  });
});

describe("resumeSession", () => {
  test("an unknown session is 404 and one whose folder is gone is 409", async () => {
    expect(await resumeSession("99999999-2222-4333-8444-555555555555", null)).toMatchObject({ ok: false, status: 404 });
    expect(await resumeSession(GONE, null)).toMatchObject({ ok: false, status: 409 });
  });

  test.skipIf(!hasTmux)("opens a window in the session's folder that starts the agent on its file", async () => {
    const r = await resumeSession(ID, SESSION);
    expect(r).toMatchObject({ ok: true, agent: "omp", cwd: join(root, "work dir") });
    const out = join(root, "out.txt");
    for (let i = 0; i < 100 && !existsSync(out); i++) await new Promise((res) => setTimeout(res, 50));
    const [cwd, ...args] = readFileSync(out, "utf8").trim().split("\n");
    expect(cwd).toBe(join(root, "work dir"));
    expect(args).toEqual(["--approval-mode=yolo", "--resume", join(root, "sessions", "p", `2026-01-01_${ID}.jsonl`)]);
  });
});
