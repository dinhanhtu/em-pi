import { describe, expect, test } from "bun:test";
import { chatPane, pathOfCode, relativeTo } from "../web/src/pathLogic.ts";

describe("pathOfCode", () => {
  test("names project files and folders, dropping ./ and a :line", () => {
    expect(pathOfCode("android/app/build/outputs/apk/release/app-release.apk")).toEqual({ path: "android/app/build/outputs/apk/release/app-release.apk", dir: false });
    expect(pathOfCode("./mobile/web/src/App.tsx:42:7")).toEqual({ path: "mobile/web/src/App.tsx", dir: false });
    expect(pathOfCode("mobile/web/src/")).toEqual({ path: "mobile/web/src", dir: true });
    expect(pathOfCode("package.json")).toEqual({ path: "package.json", dir: false });
  });
  test("leaves commands, flags, absolute paths, escapes and plain words alone", () => {
    for (const c of ["npm run check", "--no-daemon", "~/x/y.ts", "../x/y.ts", "a/../b.ts", "e.g.", "example.com", "src", "src/Makefile", "foo()", "https://x.y/z.ts"]) expect(pathOfCode(c)).toBeNull();
  });
});

describe("absolute paths", () => {
  test("are the project's own only below its root", () => {
    const p = pathOfCode("/home/travis/Develop/em-pi/android/app/x.apk")!;
    expect(relativeTo("/home/travis/Develop/em-pi", p)).toEqual({ path: "android/app/x.apk", dir: false });
    expect(relativeTo("/home/travis/Develop/em", p)).toBeNull();
    expect(relativeTo("/home/travis/Develop/em-pi/", pathOfCode("/home/travis/Develop/em-pi/")!)).toEqual({ path: "", dir: true });
    expect(pathOfCode("/a/../etc/x.ts")).toBeNull();
  });
});

describe("chatPane", () => {
  test("is the pane of a chat route only", () => {
    expect(chatPane("#/pane/%251")).toBe("%1");
    expect(chatPane("#/explorer/%251")).toBeNull();
    expect(chatPane("#/session/abc")).toBeNull();
  });
});
