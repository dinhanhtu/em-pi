import { describe, expect, test } from "bun:test";
import { parseApproval } from "../approval.ts";
import { approvalOf, confirmCutOff } from "../approval-deep.ts";
import { paneStatus } from "../pane-status.ts";

const W = 46;
const row = (s: string) => `│ ${s.padEnd(W - 4)} │`;
// A confirmation for a command long enough that, wrapped to a phone-sized pane, its title is above the lines captured.
const box = (commandLines: number) => [
  `╭─ Run this command? ${"─".repeat(W - 24)}╮`,
  ...Array.from({ length: commandLines }, (_, i) => row(i === 0 ? "rm -rf /home/me/project" : `echo step ${i}`)),
  row(""),
  row("Proceed?"),
  row(""),
  row("\u{f054} Yes"),
  row("  No"),
  row(""),
  row("↑/↓ navigate  Enter select  Esc cancel"),
  `╰${"─".repeat(W - 2)}╯`,
  "  high Sonnet 5.5  em-pi",
];
const tail = (lines: string[], n = 30) => lines.slice(-n).join("\n");

describe("a confirmation taller than the capture", () => {
  const long = box(70);

  test("the tail alone is not a readable dialog, but it is known to be one", () => {
    expect(parseApproval(tail(long))).toBeNull();
    expect(confirmCutOff(tail(long))).toBe(true);
  });

  test("it is read again from more lines, and then carries the command from the top", async () => {
    let asked = 0;
    const a = await approvalOf(tail(long), async () => (asked++, long.join("\n")));
    expect(asked).toBe(1);
    expect(a).toMatchObject({ kind: "confirm", question: "Run this command?", options: ["Yes", "No"] });
    expect(a!.detail).toContain("rm -rf /home/me/project");
  });

  test("a box that fits is read at once, without the second capture", async () => {
    const short = box(3).join("\n");
    const a = await approvalOf(short, async () => { throw new Error("no second capture wanted"); });
    expect(a?.kind).toBe("confirm");
  });

  test("the pane list says it needs you", () => {
    expect(paneStatus("omp", tail(long), true, null)).toBe("attention");
  });

  test("the same tail with a page of output under it is scrollback, and so is Yes / No without the footer", async () => {
    const output = Array.from({ length: 30 }, (_, i) => `output ${i}`).join("\n");
    expect(confirmCutOff(`${tail(long)}\n${output}`)).toBe(false);
    expect(confirmCutOff(tail(long).replace("navigate  Enter select  Esc cancel", "choose"))).toBe(false);
    expect(await approvalOf("plain output\nYes\nNo", async () => "")).toBeNull();
  });
});
