import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleUpload } from "../upload-routes.ts";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const root = mkdtempSync(join(tmpdir(), "upload-routes-"));
const before = process.env.MOBILE_UPLOAD_DIR;
beforeAll(() => { process.env.MOBILE_UPLOAD_DIR = join(root, "up"); });
afterAll(() => {
  if (before === undefined) delete process.env.MOBILE_UPLOAD_DIR;
  else process.env.MOBILE_UPLOAD_DIR = before;
  rmSync(root, { recursive: true, force: true });
});

const post = (path: string, body: Uint8Array | string, token: string | null = "t") =>
  handleUpload(new Request(`http://x${path}`, { method: "POST", body, headers: token ? { authorization: `Bearer ${token}` } : {} }), new URL(`http://x${path}`), "t");

describe("attaching to a message box that has no pane", () => {
  test("a picture and a document are saved privately and the path comes back", async () => {
    const img = (await (await post("/api/upload/image", PNG))!.json()) as { ok: boolean; path: string };
    expect(img.ok && img.path.endsWith(".png") && statSync(img.path).mode & 0o777).toBe(0o600);
    const doc = (await (await post("/api/upload/file?name=plan%20v2.pdf", "%PDF-1.4"))!.json()) as { path: string };
    expect(doc.path.endsWith("-plan_v2.pdf") && existsSync(doc.path)).toBe(true);
  });

  test("bytes that are not a picture, and a script posing as a document, are refused", async () => {
    expect((await post("/api/upload/image", "<svg onload=alert(1)>"))!.status).toBe(415);
    expect((await post("/api/upload/file?name=run.exe", "MZ"))!.status).toBe(415);
  });

  test("without the token nothing is written, and other routes are not claimed", async () => {
    expect((await post("/api/upload/image", PNG, null))!.status).toBe(401);
    expect(await post("/api/uploads", PNG)).toBeNull();
  });
});
