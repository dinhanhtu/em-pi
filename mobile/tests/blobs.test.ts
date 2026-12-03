import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleBlob, sniffImage } from "../blobs.ts";

const dir = mkdtempSync(join(tmpdir(), "blobs-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const PNG = "1".repeat(64);
const TEXT = "2".repeat(64);
writeFileSync(join(dir, PNG), new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]));
writeFileSync(join(dir, TEXT), "<script>alert(1)</script>");

const get = (path: string, token: string | null = "t", auth = true) =>
  handleBlob(new Request(`http://x${path}`, { headers: auth ? { authorization: "Bearer t" } : {} }), new URL(`http://x${path}`), token, dir);

describe("blob route", () => {
  test("serves an image with its sniffed type and refuses everything that is not one", async () => {
    const ok = (await get(`/api/blobs/${PNG}`))!;
    expect([ok.status, ok.headers.get("content-type"), ok.headers.get("x-content-type-options")]).toEqual([200, "image/png", "nosniff"]);
    expect((await get(`/api/blobs/${TEXT}`))!.status).toBe(415);
    expect((await get(`/api/blobs/${"3".repeat(64)}`))!.status).toBe(404);
  });

  test("ids that are not a sha256 never reach the file system, and a token is required", async () => {
    expect((await get("/api/blobs/..%2F..%2Fetc%2Fpasswd"))!.status).toBe(400);
    expect((await get("/api/blobs/abc"))!.status).toBe(400);
    expect((await get(`/api/blobs/${PNG}`, "t", false))!.status).toBe(401);
    expect((await get(`/api/blobs/${PNG}`, null))!.status).toBe(403);
    expect(await get("/api/sessions")).toBeNull();
  });
});

test("sniffImage knows the four raster formats", () => {
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  expect([sniffImage(webp), sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), sniffImage(new Uint8Array([0x47, 0x49, 0x46, 0x38])), sniffImage(new Uint8Array([60, 115]))]).toEqual(["image/webp", "image/jpeg", "image/gif", null]);
});
