import { describe, expect, test } from "bun:test";
import { visible } from "../tui/term.ts";
import { fillBg, formatHints, PALETTE, paintRow, roundBox, selectRow, t } from "../tui/theme.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("titanium-dracula TUI theme", () => {
  test("fillBg preserves background across inner resets and paintRow fits exact width", () => {
    const row = paintRow(`${t.cyan("omp")} ${t.fg("em-pi")}`, 20, PALETTE.selectedBg);
    expect(visible(row)).toBe(20);
    expect(row).toContain("\x1b[48;2;0;59;82m");
    expect(row.endsWith("\x1b[49m")).toBe(true);
    expect(fillBg("a\x1b[0mb", PALETTE.darkTitanium)).toContain("\x1b[0m\x1b[48;2;15;18;22m");
  });

  test("selectRow adds a left accent bar only when selected and clips to width", () => {
    const on = selectRow("hello world", true, 16);
    const off = selectRow("hello world", false, 16);
    expect(plain(on)).toBe("▎ hello world   ");
    expect(plain(off)).toBe("  hello world");
    expect(visible(on)).toBe(16);
    expect(visible(selectRow("x".repeat(40), true, 12))).toBe(12);
  });

  test("roundBox frames lines with rounded corners without exceeding width", () => {
    const box = roundBox(["line one", "a very long line that must be clipped cleanly"], 24, "Confirm");
    expect(box).toHaveLength(4);
    expect(plain(box[0]!).startsWith("╭─ Confirm ")).toBe(true);
    expect(plain(box[0]!).endsWith("╮")).toBe(true);
    expect(plain(box[3]!)).toBe(`╰${"─".repeat(22)}╯`);
    expect(box.every((l) => visible(l) === 24)).toBe(true);
  });

  test("formatHints keeps each key-action phrase contiguous", () => {
    const out = formatHints("↑↓ move · Enter open · q quit");
    expect(out).toContain("↑↓ move");
    expect(out).toContain("Enter open");
    expect(out).toContain("q quit");
    expect(plain(out)).toBe("↑↓ move │ Enter open │ q quit");
  });
});
