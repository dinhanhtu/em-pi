import { describe, expect, test } from "bun:test";
import { claudeAskPlan, parseClaudeAsk } from "../claude-ask.ts";

const R = "─".repeat(60);

describe("parseClaudeAsk & claudeAskPlan", () => {
  test("parses a single-select AskUserQuestion with descriptions and Type something.", () => {
    const screen = [
      R,
      " ☐ Database",
      "Which database should we use?",
      "",
      " ❯ 1. Postgres",
      "      Relational SQL",
      "   2. SQLite",
      "      Local file",
      "   3. Type something.",
      "",
      " Enter to select · ↑/↓ to navigate · Esc to cancel",
    ].join("\n");
    const ask = parseClaudeAsk(screen)!;
    expect(ask).not.toBeNull();
    expect(ask.otherRow).toBe(2);
    expect(ask.cursor).toBe(0);
    expect(ask.form.fields).toEqual([
      {
        question: "Which database should we use?",
        multi: false,
        options: [
          { label: "Postgres", description: "Relational SQL", checked: false, disabled: false },
          { label: "SQLite", description: "Local file", checked: false, disabled: false },
        ],
      },
    ]);
    expect(claudeAskPlan(ask, [[1]])).toEqual(["Down", "Enter"]);
    expect(claudeAskPlan(ask, [[]], ["DuckDB"])).toEqual(["Down", "Down", { text: "DuckDB" }, "Enter"]);
  });

  test("parses multi-select checkboxes and only toggles differences before advancing", () => {
    const screen = [
      R,
      " ← ☑ Auth  ☐ Features  ✓ Submit →",
      "Which features do you want?",
      "",
      "   1. [✔] Dark mode",
      " ❯ 2. [ ] Offline sync",
      "   3. [ ] Push alerts",
      "   4. [ ] Type something",
      "",
      " Space to toggle · Tab/Arrow keys to navigate · Esc to cancel",
    ].join("\n");
    const ask = parseClaudeAsk(screen)!;
    expect(ask.form.fields[0]?.multi).toBe(true);
    expect(ask.form.fields[0]?.options.map((o) => o.checked)).toEqual([true, false, false]);
    expect(ask.cursor).toBe(1);
    expect(ask.otherRow).toBe(3);
    expect(ask.hasTabs).toBe(true);
    // Want [2] only: uncheck 0 (Up), check 2 (Down, Down), then Tab to Submit.
    expect(claudeAskPlan(ask, [[2]])).toEqual(["Up", "Space", "Down", "Down", "Space", "Tab"]);
  });

  test("parses multi-select with explicit Next row and Review your answers screen", () => {
    const multiNext = [
      R,
      "Pick targets:",
      " ❯ 1. [ ] Web",
      "   2. [ ] Android",
      "   3. Next",
      " Esc to cancel",
    ].join("\n");
    const m = parseClaudeAsk(multiNext)!;
    expect(m.submitRow).toBe(2);
    expect(claudeAskPlan(m, [[0, 1]])).toEqual(["Space", "Down", "Space", "Down", "Enter"]);

    const review = [
      R,
      " ← ☑ Database  ☑ Features  ✓ Submit →",
      "Review your answers",
      "",
      "  Database",
      "    → SQLite",
      "",
      " ❯ 1. Submit answers",
      "   2. Cancel",
      " Esc to cancel · Enter to confirm",
    ].join("\n");
    const r = parseClaudeAsk(review)!;
    expect(r.otherRow).toBeNull();
    expect(r.form.fields[0]?.options.map((o) => o.label)).toEqual(["Submit answers", "Cancel"]);
    expect(claudeAskPlan(r, [[0]])).toEqual(["Enter"]);
  });

  test("ignores Yes/No permission approvals and scrolled-up history", () => {
    const approval = [
      R,
      " Bash command",
      R,
      " ls -la",
      R,
      "Do you want to proceed?",
      " ❯ 1. Yes",
      "   2. No",
      " Esc to cancel",
    ].join("\n");
    expect(parseClaudeAsk(approval)).toBeNull();

    const scrollback = [
      R,
      "Which database?",
      " ❯ 1. Postgres",
      "   2. SQLite",
      " Esc to cancel",
      ...Array.from({ length: 12 }, (_, i) => `later output ${i}`),
    ].join("\n");
    expect(parseClaudeAsk(scrollback)).toBeNull();
  });
});
