import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveReplyImage } from "../reply-image.ts";
import { imageOf } from "../web/src/markdown.ts";

let base = "";
let project = "";
let pictures = "";
let elsewhere = "";

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "empi-reply-image-"));
  project = join(base, "project");
  pictures = join(base, "Pictures");
  elsewhere = join(base, "elsewhere");
  for (const d of [project, pictures, elsewhere]) mkdirSync(d);
  writeFileSync(join(project, "a.png"), "png");
  writeFileSync(join(pictures, "shot.PNG"), "png");
  writeFileSync(join(elsewhere, "secret.png"), "png");
  writeFileSync(join(elsewhere, "notes.txt"), "text");
  symlinkSync(join(elsewhere, "secret.png"), join(project, "link.png"));
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

describe("resolveReplyImage", () => {
  test("a picture in the project or a named folder is served, by absolute or relative path", () => {
    expect(resolveReplyImage(project, "a.png", [pictures])).toMatchObject({ ok: true, type: "image/png" });
    expect(resolveReplyImage(project, join(project, "a.png"), [pictures])).toMatchObject({ ok: true });
    expect(resolveReplyImage(project, `file://${join(pictures, "shot.PNG")}`, [pictures])).toMatchObject({ ok: true, name: "shot.PNG" });
  });

  test("a picture elsewhere, a symlink out of the allowed folders, a non-image and svg are refused", () => {
    expect(resolveReplyImage(project, join(elsewhere, "secret.png"), [pictures])).toMatchObject({ ok: false, status: 404 });
    expect(resolveReplyImage(project, "link.png", [pictures])).toMatchObject({ ok: false, status: 404 });
    expect(resolveReplyImage(project, join(elsewhere, "notes.txt"), [pictures])).toMatchObject({ ok: false, status: 415 });
    expect(resolveReplyImage(project, "../elsewhere/secret.png", [pictures])).toMatchObject({ ok: false, status: 404 });
    expect(resolveReplyImage(project, "x.svg", [pictures])).toMatchObject({ ok: false, status: 415 });
  });
});

describe("imageOf", () => {
  test("reads an img tag with either quote, in any attribute order, and the markdown form", () => {
    expect(imageOf('<img src="/p/a b.png" alt="Two words">')).toEqual({ src: "/p/a b.png", alt: "Two words" });
    expect(imageOf("<img alt='x' src='/a.png'>")).toEqual({ src: "/a.png", alt: "x" });
    expect(imageOf('<img\nsrc="/a.png"\nalt="line\nbreak">')).toEqual({ src: "/a.png", alt: "line\nbreak" });
    expect(imageOf("![chart](/tmp/c.png)")).toEqual({ src: "/tmp/c.png", alt: "chart" });
  });

  test("an img without a source, or other text, is not a picture", () => {
    expect(imageOf('<img alt="x">')).toBeNull();
    expect(imageOf("[link](/a.png)")).toBeNull();
    expect(imageOf("<imgx src='a'>")).toBeNull();
  });
});
