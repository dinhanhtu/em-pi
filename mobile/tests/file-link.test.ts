import { describe, expect, test } from "bun:test";
import { fileLink, type FilesHost } from "../file-link.ts";

const host: FilesHost = { url: "https://files.example", root: "/home/me/Develop" };

describe("fileLink", () => {
  test("maps a path under the root, hidden folders included, and encodes each segment", () => {
    expect(fileLink(host, "/home/me/Develop/phisio/.archify/job 1/a#b.html")).toBe("https://files.example/phisio/.archify/job%201/a%23b.html");
  });
  test("has no link outside the root, for a sibling that shares its prefix, or after a .. climbs out", () => {
    expect(fileLink(host, "/home/me/other/x.txt")).toBeNull();
    expect(fileLink(host, "/home/me/Develop-old/x.txt")).toBeNull();
    expect(fileLink(host, "/home/me/Develop/../.ssh/id_ed25519")).toBeNull();
    expect(fileLink(host, "/home/me/Develop")).toBeNull();
    expect(fileLink(host, "relative/x.txt")).toBeNull();
  });
});
