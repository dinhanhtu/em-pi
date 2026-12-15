import { describe, expect, test } from "bun:test";
import { codeToCopy } from "../web/src/codeCopy.ts";
import { fenceLang } from "../web/src/logic.ts";

describe("codeToCopy", () => {
  test("a fence's body loses only the newline before the closing fence", () => {
    const { code } = fenceLang("sh\nnpm run build\n  --flag\n");
    expect(codeToCopy(code)).toBe("npm run build\n  --flag");
  });

  test("blank lines inside and indentation are kept; a CRLF ending goes too", () => {
    expect(codeToCopy("a\n\n  b\r\n")).toBe("a\n\n  b");
  });

  test("an empty or blank fence has nothing to copy", () => {
    expect(codeToCopy("")).toBeNull();
    expect(codeToCopy("  \n\n")).toBeNull();
  });
});
