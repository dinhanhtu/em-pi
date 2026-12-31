import { describe, expect, test } from "bun:test";
import { agyAskPlan, parseAgyAsk } from "../agy-ask.ts";
import { isAllowedKey, keyBytes } from "../agents.ts";
import { paneStatus } from "../pane-status.ts";
import { paneKeyName } from "../tui/pane-keys.ts";

const SCREENSHOT_MENU = `Question 1/1: Which items should I build first?

> 1. [ ] (Recommended) TUI: \`/compact\` key + context % in pane header and list
  2. [ ] (Recommended) TUI: \`]\` / \`[\` jump queue for waiting (\`attention\`) panes
  3. [ ] Mobile: Live \`agy\` auto-compact feedback + route tests (\`ghost-
routes.test.ts\`)
  4. [ ] Mobile: Swipe/next-prev waiting panes in \`AttentionPopup\`
  5. [ ] Mobile: Live Settings for \`agy\` auto-compact threshold & Ollama model
  6. [ ] TUI: Search jump (\`n\`/\`N\`) & visual char/word select
  7. Write-in...

↑/↓ Navigate · space Toggle · enter Submit · esc Skip
Gemini Helium (Medium)
Context: 201.7K/1.0M | 19.2% | Tokens: 98.5K↑ 77.7K↓
Today: 2.7M | 7d: 5.2M`;

describe("special keys (Space, x)", () => {
  test("server and TUI keys mode accept Space and x", () => {
    expect(isAllowedKey("Space")).toBe(true);
    expect(isAllowedKey("x")).toBe(true);
    expect(isAllowedKey("M-Space")).toBe(true);
    expect(keyBytes("Space")).toBe(" ");
    expect(keyBytes("x")).toBe("x");
    expect(paneKeyName(" ")).toBe("Space");
    expect(paneKeyName("x")).toBe("x");
  });
});

describe("parseAgyAsk", () => {
  test("parses multi-select agy ask_question screen with wrapped option, Write-in, and statusLine", () => {
    const parsed = parseAgyAsk(SCREENSHOT_MENU);
    expect(parsed).not.toBeNull();
    expect(parsed!.cursor).toBe(0);
    expect(parsed!.otherRow).toBe(6);
    const f = parsed!.form.fields[0]!;
    expect(f.question).toBe("Which items should I build first?");
    expect(f.multi).toBe(true);
    expect(f.options).toHaveLength(6);
    expect(f.options[2]!.label).toContain("ghost- routes.test.ts");
  });

  test("builds Up/Down/Space/Enter steps for multi-select picks", () => {
    const parsed = parseAgyAsk(SCREENSHOT_MENU)!;
    expect(agyAskPlan(parsed, [[0, 2]])).toEqual(["Space", "Down", "Down", "Space", "Enter"]);
    expect(agyAskPlan(parsed, [[]], ["custom answer"])).toEqual([
      "Down", "Down", "Down", "Down", "Down", "Down", "Enter", { text: "custom answer" }, "Enter",
    ]);
    expect(agyAskPlan(parsed, [[]])).toBeNull();
  });

  test("parses single-select agy menu and navigates to choice", () => {
    const screen = `Question 1/2: Pick one\n\n  1. Alpha\n> 2. Beta\n  3. Write-in...\n\n↑/↓ Navigate · enter Select · esc Cancel`;
    const parsed = parseAgyAsk(screen)!;
    expect(parsed.cursor).toBe(1);
    expect(parsed.form.fields[0]!.multi).toBe(false);
    expect(agyAskPlan(parsed, [[0]])).toEqual(["Up", "Enter"]);
    expect(agyAskPlan(parsed, [[]], ["other"])).toEqual(["Down", "Enter", { text: "other" }, "Enter"]);
  });

  test("paneStatus reports attention for an open agy ask menu", () => {
    expect(paneStatus("agy", SCREENSHOT_MENU, false, null)).toBe("attention");
    expect(paneStatus("agy", "Gemini Helium (Medium)\n> ", false, null)).toBe("idle");
  });
});
