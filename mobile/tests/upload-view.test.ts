import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPage, type Entry } from "../transcript.ts";
import { readForward } from "../transcript-forward.ts";
import { handleUpload, listUploads, withUploadImages } from "../upload-view.ts";

const dir = mkdtempSync(join(tmpdir(), "upview-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const PNG = "20261214061801-e16add13.png";
const TEXT = "20261214061802-aaaaaaaa.png";
writeFileSync(join(dir, PNG), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));
writeFileSync(join(dir, TEXT), "<script>alert(1)</script>");

const get = (path: string, token: string | null = "t", auth = true) =>
  handleUpload(new Request(`http://x${path}`, { headers: auth ? { authorization: "Bearer t" } : {} }), new URL(`http://x${path}`), token, dir);
const user = (text: string): Entry => ({ id: "1", ts: "", kind: "user", text });

describe("upload route", () => {
  test("serves a saved picture and refuses a file whose bytes are not one", async () => {
    const ok = (await get(`/api/uploads/${PNG}`))!;
    expect([ok.status, ok.headers.get("content-type")]).toEqual([200, "image/png"]);
    expect((await get(`/api/uploads/${TEXT}`))!.status).toBe(415);
    expect((await get("/api/uploads/20261214061803-bbbbbbbb.png"))!.status).toBe(404);
  });

  test("a name that is not one this server made, a missing token and other routes never reach a file", async () => {
    expect((await get("/api/uploads/..%2Fsecret.png"))!.status).toBe(400);
    expect((await get("/api/uploads/notes.txt"))!.status).toBe(400);
    expect((await get(`/api/uploads/${PNG}`, "t", false))!.status).toBe(401);
    expect(await get("/api/blobs/x")).toBeNull();
  });
});

describe("a message that mentions an upload", () => {
  test("gets the picture so another device shows it, and only for an upload that exists here", () => {
    const e = withUploadImages(user(`@${join(dir, PNG)} look at this`), dir);
    expect(e.images).toEqual([`/api/uploads/${PNG}`]);
    expect(withUploadImages(user(`@${join(dir, "20261214061803-bbbbbbbb.png")} gone`), dir).images).toBeUndefined();
    expect(withUploadImages(user("@/etc/passwd"), dir).images).toBeUndefined();
    expect(withUploadImages(user(`@${join(dir, "sub", PNG)}`), dir).images).toBeUndefined();
  });

  test("the same upload twice shows once, and an assistant message is left alone", () => {
    const text = `@${join(dir, PNG)} and again @${join(dir, PNG)}`;
    expect(withUploadImages(user(text), dir).images).toEqual([`/api/uploads/${PNG}`]);
    expect(withUploadImages({ ...user(text), kind: "assistant" }, dir).images).toBeUndefined();
    const had = { ...user(text), images: [`/api/uploads/${PNG}`] };
    expect(withUploadImages(had, dir).images).toEqual([`/api/uploads/${PNG}`]);
  });
});

describe("the transcript readers", () => {
  test("both directions hand the picture to a user message that mentions an upload", async () => {
    const was = process.env.MOBILE_UPLOAD_DIR;
    process.env.MOBILE_UPLOAD_DIR = dir;
    try {
      const file = join(dir, "s.jsonl");
      const line = { type: "message", id: "a", timestamp: "2026-12-14T06:18:00Z", message: { role: "user", content: [{ type: "text", text: `@${join(dir, PNG)} check this` }] } };
      writeFileSync(file, `${JSON.stringify(line)}\n`);
      expect((await readPage(file)).entries[0]!.images).toEqual([`/api/uploads/${PNG}`]);
      expect((await readForward(file)).entries[0]!.images).toEqual([`/api/uploads/${PNG}`]);
    } finally {
      if (was === undefined) delete process.env.MOBILE_UPLOAD_DIR;
      else process.env.MOBILE_UPLOAD_DIR = was;
    }
  });
});

describe("the list of uploads to pick from", () => {
  test("is newest first, holds only files this server made, and is empty when nothing was ever attached", async () => {
    writeFileSync(join(dir, "20261214061900-cccccccc.jpg"), new Uint8Array([0xff, 0xd8, 0xff, 0]));
    writeFileSync(join(dir, "notes.txt"), "x");
    const got = (await (await get("/api/uploads"))!.json()) as { pictures: { name: string; path: string; url: string }[] };
    expect(got.pictures.map((p) => p.name)).toEqual(["20261214061900-cccccccc.jpg", TEXT, PNG]);
    expect(got.pictures[0]).toEqual({ name: "20261214061900-cccccccc.jpg", path: join(dir, "20261214061900-cccccccc.jpg"), url: "/api/uploads/20261214061900-cccccccc.jpg" });
    expect(listUploads(join(dir, "missing"))).toEqual([]);
    expect((await get("/api/uploads", "t", false))!.status).toBe(401);
  });
});
