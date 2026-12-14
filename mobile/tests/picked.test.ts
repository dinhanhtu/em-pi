import { describe, expect, test } from "bun:test";
import { takePicked } from "../web/src/picked.ts";

/** A file box as a browser has it: emptying `value` empties `files`, which is the same live list. */
function box(names: string[]) {
  const live: File[] = names.map((n) => new File(["x"], n));
  return {
    files: live as ArrayLike<File> | null,
    get value() {
      return live.length ? `C:\\fakepath\\${live[0]!.name}` : "";
    },
    set value(v: string) {
      if (v === "") live.length = 0;
    },
  };
}

describe("takePicked", () => {
  test("keeps the files after it empties the box, so the same picture can be picked again at once", () => {
    const input = box(["a.png", "b.png"]);
    const got = takePicked(input);
    expect(got.map((f) => f.name)).toEqual(["a.png", "b.png"]);
    expect(input.value).toBe("");
    expect(input.files!.length).toBe(0);
  });

  test("a picker that closed without a file gives an empty list", () => {
    expect(takePicked({ files: null, value: "" })).toEqual([]);
    expect(takePicked(box([]))).toEqual([]);
  });
});
