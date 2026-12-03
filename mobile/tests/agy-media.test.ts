import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAgyMedia, isMediaPath, mediaUrl } from "../agy-media.ts";
import { renderAgyEntry } from "../agy-transcript.ts";

const ID = "aa000009-0000-4000-8000-000000000009";
const root = mkdtempSync(join(tmpdir(), "agy-media-"));
const outside = mkdtempSync(join(tmpdir(), "agy-outside-"));
const saved = { AGY_DIR: process.env.AGY_DIR };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const upload = join(root, "brain", ID, ".user_uploaded", "uploaded_media_1.png");

beforeAll(() => {
  process.env.AGY_DIR = root;
  mkdirSync(join(root, "brain", ID, ".user_uploaded"), { recursive: true });
  writeFileSync(upload, PNG);
  writeFileSync(join(root, "brain", ID, "notes.png"), "<script>alert(1)</script>"); // wrong bytes for its name
  writeFileSync(join(outside, "secret.png"), PNG);
  symlinkSync(join(outside, "secret.png"), join(root, "brain", ID, "link.png"));
});
afterAll(() => {
  if (saved.AGY_DIR === undefined) delete process.env.AGY_DIR;
  else process.env.AGY_DIR = saved.AGY_DIR;
  rmSync(root, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
});

const get = (path: string, auth = true) => handleAgyMedia(new Request(`http://x${path}`, { headers: auth ? { authorization: "Bearer t" } : {} }), new URL(`http://x${path}`), "t");
const media = (p: string) => `/api/sessions/${ID}/media?path=${encodeURIComponent(p)}`;

describe("agy transcript images", () => {
  test("uploaded images and viewed screenshots get URLs; other paths and non-images do not", () => {
    const meta = `<USER_REQUEST>\nlook\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe user has uploaded 2 image(s):\n- ${upload}\n- /etc/passwd.png\nYou can embed these.\n</ADDITIONAL_METADATA>`;
    const [user] = renderAgyEntry({ step_index: 1, type: "USER_INPUT", created_at: "t", content: meta }, ID);
    expect(user).toMatchObject({ kind: "user", text: "look", images: [mediaUrl(ID, upload)] });
    const [view] = renderAgyEntry({ step_index: 2, type: "PLANNER_RESPONSE", created_at: "t", tool_calls: [{ name: "view_file", args: { AbsolutePath: JSON.stringify(upload) } }] }, ID);
    expect(view!.images).toEqual([mediaUrl(ID, upload)]);
    const [notImage] = renderAgyEntry({ step_index: 3, type: "PLANNER_RESPONSE", created_at: "t", tool_calls: [{ name: "view_file", args: { AbsolutePath: JSON.stringify(join(root, "brain", ID, "a.ts")) } }] }, ID);
    expect(notImage!.images).toBeUndefined();
  });

  test("an upload-only message still shows, and a path with .. is never offered", () => {
    const only = renderAgyEntry({ step_index: 4, type: "USER_INPUT", created_at: "t", content: `<USER_REQUEST>\n\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nThe user has uploaded 1 image(s):\n- ${upload}\n</ADDITIONAL_METADATA>` }, ID);
    expect(only).toMatchObject([{ kind: "user", text: "", images: [mediaUrl(ID, upload)] }]);
    expect(isMediaPath(ID, `${root}/brain/${ID}/../other/x.png`)).toBe(false);
  });
});

describe("agy media route", () => {
  test("serves an allowed image and refuses wrong bytes, symlinks that leave the folder, and paths outside it", async () => {
    const ok = (await get(media(upload)))!;
    expect([ok.status, ok.headers.get("content-type")]).toEqual([200, "image/png"]);
    expect((await get(media(join(root, "brain", ID, "notes.png"))))!.status).toBe(415);
    expect((await get(media(join(root, "brain", ID, "link.png"))))!.status).toBe(403);
    expect((await get(media(join(outside, "secret.png"))))!.status).toBe(403);
    expect((await get(media(join(root, "brain", ID, "missing.png"))))!.status).toBe(404);
  });

  test("needs a token, a UUID id, an absolute image path", async () => {
    expect((await get(media(upload), false))!.status).toBe(401);
    expect((await get(`/api/sessions/not-a-uuid/media?path=${encodeURIComponent(upload)}`))!.status).toBe(400);
    expect((await get(`/api/sessions/${ID}/media?path=relative.png`))!.status).toBe(400);
    expect((await get(`/api/sessions/${ID}/media?path=${encodeURIComponent("/etc/passwd")}`))!.status).toBe(400);
    expect(await get("/api/sessions")).toBeNull();
  });
});
