import { describe, expect, test } from "bun:test";
import { pushUnsupportedNote } from "../web/src/pushNote.ts";

describe("pushUnsupportedNote", () => {
  test("plain HTTP names the secure address the server knows", () => {
    expect(pushUnsupportedNote(false, "http://100.1.2.3:4790", "https://em-pi.example")).toContain("Open https://em-pi.example instead");
  });

  test("plain HTTP without a different secure address says so without a link", () => {
    for (const url of [null, "http://100.1.2.3:4790", "https://em-pi.example"]) {
      const here = url === "https://em-pi.example" ? "https://em-pi.example" : "http://100.1.2.3:4790";
      expect(pushUnsupportedNote(false, here, url)).not.toMatch(/Open https?:\/\//);
      expect(pushUnsupportedNote(false, here, url)).toContain("HTTPS");
    }
  });

  test("a secure page that still cannot take push points at the Home Screen", () => {
    expect(pushUnsupportedNote(true, "https://em-pi.example", null)).toContain("Home Screen");
  });
});
