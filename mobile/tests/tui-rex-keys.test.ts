import { describe, expect, test } from "bun:test";
import { paneKeyName } from "../tui/pane-keys.ts";
import { rexKey, rexSendKey, type Run } from "../rex.ts";

// Keys mode forwards the names below to a rex `rx:` block; a name rex cannot take is typed into the block as the word it spells.
const FORWARDED = ["up", "down", "left", "right", "pgup", "pgdn", "home", "end", "enter", "esc", "tab", "shift-tab", "backspace", " ", "ctrl-u", "ctrl-w", "ctrl-c", "y", "n", "x"];

describe("Keys mode on a rex pane", () => {
  test("every named key keys mode sends is pressed in the block, not typed as a word", () => {
    for (const k of FORWARDED) {
      const name = paneKeyName(k)!;
      expect(rexKey(name), `${k} -> ${name}`).not.toBeNull();
    }
    expect(rexKey("Space")).toBe("space");
  });

  test("Space is a key press for rex, so a picker's box is ticked instead of the word Space being typed", async () => {
    const calls: string[][] = [];
    const run: Run = async (args) => (calls.push(args), "");
    await rexSendKey("rx:a1b2c3", "Space", run);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("send-key");
    expect(calls[0]).toContain("space");
    expect(calls[0]).not.toContain("send");
  });
});
