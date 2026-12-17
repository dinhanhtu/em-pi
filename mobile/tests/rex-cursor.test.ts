import { describe, expect, test } from "bun:test";
import { ghostIn } from "../ghost.ts";
import { cursorFromVt, rexCursorOf } from "../rex-cursor.ts";
import { blankRow, vtToSgr } from "../rex-vt.ts";

const vt = (rows: string[], r: number, c: number) => `${rows.join("\r\n")}\x1b[${r};${c}H`;

describe("cursorFromVt", () => {
  test("a full screen reads the cursor straight off the row number", () => {
    expect(cursorFromVt(vt(["old", "a", "b", "c", "d"], 2, 5), 4)).toEqual({ x: 4, y: 1 });
  });

  test("blank rows under the content shift the row, as rexCapture drops them before it keeps the last rows", () => {
    const scrollback = Array.from({ length: 10 }, (_, i) => `sb${i}`);
    const screen = ["top", "draft", "", ""];
    expect(cursorFromVt(vt([...scrollback, ...screen], 2, 1), 4)).toEqual({ x: 0, y: 3 });
  });

  test("with no scrollback the blank rows cost nothing", () => {
    expect(cursorFromVt(vt(["a", "b", "", ""], 2, 3), 4)).toEqual({ x: 2, y: 1 });
  });

  test("a stream without a cursor position gives none", () => {
    expect(cursorFromVt("a\r\nb", 4)).toBeNull();
  });

  test("the row it names is the row rexCapture's text holds, so omp's suggestion reads as a ghost", () => {
    const rule = "─".repeat(40);
    const screen = ["scroll", "answer", "", rule, " Now say bye in 3 words", rule, "status", "", ""];
    const out = vt([...Array.from({ length: 6 }, () => "older"), ...screen], 5, 2);
    const at = cursorFromVt(out, screen.length)!;
    const lines = vtToSgr(out.replace(/\x1b\[\d+;\d+H$/, "")).split("\n");
    while (blankRow(lines.at(-1)!)) lines.pop();
    const shown = lines.slice(-screen.length).join("\n");
    expect(ghostIn("omp", shown, at, "Now say bye in 3 words")).toBe("Now say bye in 3 words");
  });
});

describe("rexCursorOf", () => {
  test("asks rex for the vt stream with the cursor and the block's rows", async () => {
    const calls: string[][] = [];
    const run = async (args: string[]) => {
      calls.push(args);
      return args.includes("size") ? JSON.stringify({ rows: 2 }) : JSON.stringify({ content: vt(["x", "y"], 2, 4) });
    };
    expect(await rexCursorOf("rx:c1a3f9", run)).toEqual({ x: 3, y: 1 });
    expect(calls[0]).toContain("c1a3f9");
    expect(calls[0]!.at(-1)).toContain('"extra_cursor":true');
  });

  test("a rex that fails reads as no cursor", async () => {
    expect(await rexCursorOf("rx:c1a3f9", async () => null)).toBeNull();
  });
});

describe("vtToSgr blank runs", () => {
  test("cursor-forward becomes the spaces it stands for, keeping the colour around it", () => {
    expect(vtToSgr("\x1b[1C\x1b[38;5;59mab\x1b[3Cc\x1b[0m\r")).toBe(" \x1b[38;5;59mab   c\x1b[0m");
  });
});
