import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleApi } from "../routes.ts";
import { MAX_FILE_BYTES, MAX_IMAGE_BYTES, attachFile, attachImage, imageType } from "../uploads.ts";

const hasTmux = Bun.which("tmux") !== null;
const root = mkdtempSync(join(tmpdir(), "uploads-"));
const dir = join(root, "up");
const SESSION = `emtest-up-${process.pid}`;
const sh = (cmd: string[]) => Bun.spawnSync(cmd, { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
let agentPane = "", plainPane = "";

beforeAll(async () => {
  if (!hasTmux) return;
  mkdirSync(join(root, "bin"));
  copyFileSync(Bun.which("bash")!, join(root, "bin", "claude")); // stands in for an agent: tmux names the pane's command "claude"
  sh(["tmux", "new-session", "-d", "-s", SESSION, "-x", "100", "-y", "20", `env PATH=${join(root, "bin")}:${process.env.PATH} claude -c 'sleep 30.9; :'`]);
  sh(["tmux", "new-window", "-t", SESSION, "sleep 600"]);
  await Bun.sleep(700);
  const panes = sh(["tmux", "list-panes", "-s", "-t", SESSION, "-F", "#{pane_id} #{pane_current_command}"]).split("\n");
  agentPane = panes.find((l) => l.endsWith(" claude"))?.split(" ")[0] ?? "";
  plainPane = panes.find((l) => l.endsWith(" sleep"))?.split(" ")[0] ?? "";
});
afterAll(() => {
  if (hasTmux) sh(["tmux", "kill-session", "-t", SESSION]);
  rmSync(root, { recursive: true, force: true });
});

describe("telling a picture from its bytes", () => {
  test("png, jpeg, gif and webp are accepted; anything else is not, whatever the client claims", () => {
    expect(imageType(PNG)).toBe("png");
    expect(imageType(JPG)).toBe("jpg");
    expect(imageType(new TextEncoder().encode("GIF89a.."))).toBe("gif");
    expect(imageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(imageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(imageType(new TextEncoder().encode("#!/bin/sh\nrm -rf ~"))).toBeNull();
    expect(imageType(new Uint8Array())).toBeNull();
  });
});

describe.skipIf(!hasTmux)("attaching a picture to a pane", () => {
  test("it is saved privately under the upload dir with the right extension", async () => {
    const r = await attachImage(agentPane, PNG, dir);
    expect(r.ok).toBe(true);
    const path = (r as { path: string }).path;
    expect(path.startsWith(dir) && path.endsWith(".png")).toBe(true);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(new Uint8Array(await Bun.file(path).arrayBuffer())).toEqual(PNG);
  });

  test("a non-image, an empty body and an oversize body are refused and write nothing", async () => {
    const before = readdirSync(dir).length;
    expect(await attachImage(agentPane, new TextEncoder().encode("not an image"), dir)).toMatchObject({ ok: false, status: 415 });
    expect(await attachImage(agentPane, new Uint8Array(), dir)).toMatchObject({ ok: false, status: 413 });
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG);
    expect(await attachImage(agentPane, big, dir)).toMatchObject({ ok: false, status: 413 });
    expect(readdirSync(dir).length).toBe(before);
  });

  test("a pane with no agent, or no pane, takes nothing", async () => {
    expect(await attachImage(plainPane, PNG, dir)).toMatchObject({ ok: false, status: 403 });
    expect(await attachImage("%999999", PNG, dir)).toMatchObject({ ok: false, status: 404 });
  });

  test("pictures older than a week are deleted on the next upload, newer ones stay", async () => {
    const old = join(dir, "old.png");
    const recent = join(dir, "recent.png");
    for (const f of [old, recent]) writeFileSync(f, PNG);
    const eightDays = new Date(Date.now() - 8 * 24 * 3600 * 1000);
    utimesSync(old, eightDays, eightDays);
    await attachImage(agentPane, JPG, dir);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(recent)).toBe(true);
  });

  test("the route needs a write token and refuses a declared oversize body before reading it", async () => {
    const ctx = { token: "t" } as Parameters<typeof handleApi>[2];
    const u = `http://x/api/panes/${encodeURIComponent(agentPane)}/image`;
    const call = (headers: Record<string, string>) => handleApi(new Request(u, { method: "POST", headers, body: PNG }), new URL(u), ctx);
    expect((await call({ authorization: "Bearer wrong" }))!.status).toBeGreaterThanOrEqual(401);
    expect((await call({ authorization: "Bearer t", "content-length": String(MAX_IMAGE_BYTES + 1) }))!.status).toBe(413);
  });
});

const DOCX = new TextEncoder().encode("PK\u0003\u0004 a docx body");

describe.skipIf(!hasTmux)("attaching a document to a pane", () => {
  test("it keeps a safe name and lands under the upload dir", async () => {
    const r = await attachFile(agentPane, "spec final.docx", DOCX, dir);
    expect(r.ok).toBe(true);
    const path = (r as { path: string }).path;
    expect(path.startsWith(dir + "/")).toBe(true);
    expect(path.endsWith("-spec_final.docx")).toBe(true);
    expect(existsSync(path)).toBe(true);
  });

  test("an unknown extension, an empty body and an oversize body are refused and write nothing", async () => {
    const before = readdirSync(dir).length;
    expect(await attachFile(agentPane, "payload.exe", DOCX, dir)).toMatchObject({ ok: false, status: 415 });
    expect(await attachFile(agentPane, "noext", DOCX, dir)).toMatchObject({ ok: false, status: 415 });
    expect(await attachFile(agentPane, "a.txt", new Uint8Array(), dir)).toMatchObject({ ok: false, status: 413 });
    expect(await attachFile(agentPane, "a.pdf", new Uint8Array(MAX_FILE_BYTES + 1), dir)).toMatchObject({ ok: false, status: 413 });
    expect(readdirSync(dir).length).toBe(before);
  });

  test("a pane with no agent, or no pane, takes nothing", async () => {
    expect(await attachFile(plainPane, "a.docx", DOCX, dir)).toMatchObject({ ok: false, status: 403 });
    expect(await attachFile("%999999", "a.docx", DOCX, dir)).toMatchObject({ ok: false, status: 404 });
  });

  test("the route needs a write token and refuses a declared oversize body before reading it", async () => {
    const ctx = { token: "t" } as Parameters<typeof handleApi>[2];
    const u = `http://x/api/panes/${encodeURIComponent(agentPane)}/file?name=a.docx`;
    const call = (headers: Record<string, string>) => handleApi(new Request(u, { method: "POST", headers, body: DOCX }), new URL(u), ctx);
    expect((await call({ authorization: "Bearer wrong" }))!.status).toBeGreaterThanOrEqual(401);
    expect((await call({ authorization: "Bearer t", "content-length": String(MAX_FILE_BYTES + 1) }))!.status).toBe(413);
  });
});
