import { describe, expect, test } from "bun:test";
import { atMatches, atPrefix, completeAt, type AtProject } from "../web/src/atProjects.ts";

const projects: AtProject[] = [
  { name: "notes", git: false },
  { name: "em-pi", git: true },
  { name: "em", git: true },
  { name: "raspberry-pi-3b", git: true, open: 1 },
  { name: "empty-dir", git: false },
  { name: "em-pi/mobile", git: true, open: 3 },
];

describe("@ in a message", () => {
  test("only an @ that ends the text, at the start or after a space, asks for a project", () => {
    expect(atPrefix("ask to @em")).toBe("em");
    expect(atPrefix("@")).toBe("");
    expect(atPrefix("mail me@example")).toBeNull();
    expect(atPrefix("ask to @em-pi run it")).toBeNull();
  });

  test("a bare @ lists projects with a pane open, then git folders; a prefix keeps those that start with it, then those with a word that does", () => {
    expect(atMatches(projects, "").map((p) => p.name)).toEqual(["raspberry-pi-3b", "em", "em-pi", "empty-dir", "notes"]);
    expect(atMatches(projects, "em").map((p) => p.name)).toEqual(["em-pi", "empty-dir"]); // the complete name is not offered again
    expect(atMatches(projects, "pi").map((p) => p.name)).toEqual(["raspberry-pi-3b", "em-pi"]);
    expect(atMatches(projects, "zzz")).toEqual([]);
    expect(atMatches(projects, "mobile")).toEqual([]); // nested folders are left out, even with a pane open
  });

  test("a chosen project finishes the @word and leaves a space to go on typing", () => {
    expect(completeAt("ask to @em", "em-pi")).toBe("ask to @em-pi ");
    expect(completeAt("@ra", "raspberry-pi-3b")).toBe("@raspberry-pi-3b ");
  });
});
