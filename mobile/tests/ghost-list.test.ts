import { describe, expect, test } from "bun:test";
import { fromList, fromLists, pathCandidates, namePrefixes } from "../web/src/ui/ghostList.ts";

const ask = (list: string[], line: string) => fromList(list)(line, new AbortController().signal);

describe("fromList", () => {
  test("takes the newest entry that continues the line", async () => {
    expect(await ask(["run tests now", "run tests"], "run")).toBe("run tests now");
  });
  test("never suggests the line itself, a multi-line entry or a different start", async () => {
    expect(await ask(["same"], "same")).toBeNull();
    expect(await ask(["multi\nline"], "multi")).toBeNull();
    expect(await ask(["Run tests"], "run")).toBeNull();
  });
});

const askAll = (lists: string[][], line: string) => fromLists(lists)(line, new AbortController().signal);

describe("fromLists", () => {
  test("an earlier list wins over a later one, then order within a list", async () => {
    expect(await askAll([["read the docs"], ["README.md", "readme.txt"]], "rea")).toBe("read the docs");
    expect(await askAll([[], ["README.md", "readme.txt"]], "rea")).toBe("README.md");
  });
  test("ignores case when matching and returns the candidate's own case", async () => {
    expect(await askAll([["README.md"]], "rEa")).toBe("README.md");
  });
  test("never offers the line itself in any case, or a multi-line entry", async () => {
    expect(await askAll([["README"], ["multi\nline"]], "readme")).toBeNull();
    expect(await askAll([["multi\nline"]], "multi")).toBeNull();
  });
});

describe("pathCandidates", () => {
  test("keeps each path and its file name once, in order", () => {
    expect(pathCandidates(["src/App.tsx", "lib/App.tsx", "README.md", "src/"])).toEqual(["src/App.tsx", "App.tsx", "lib/App.tsx", "README.md", "src/"]);
  });
});

describe("namePrefixes", () => {
  test("every folder level once, names without a slash give none", () => {
    expect(namePrefixes(["feature/a/x", "feature/b", "main", "fix/y", "feature/a/z"])).toEqual(["feature/", "feature/a/", "fix/"]);
  });
});
