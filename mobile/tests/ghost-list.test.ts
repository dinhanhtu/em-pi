import { describe, expect, test } from "bun:test";
import { fromList } from "../web/src/ui/ghostList.ts";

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
