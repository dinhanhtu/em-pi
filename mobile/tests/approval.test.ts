import { describe, expect, test } from "bun:test";
import { approvalKeys, choiceIndex, parseApproval } from "../approval.ts";
import { Notifier, buildWaitPayload } from "../notify.ts";

const dialog = (tool: string, detail: string[], cursor = "\u{f054}") =>
  [
    " Running echo command",
    `╭─ Allow tool: ${tool} ──────────────────────╮`,
    ...detail.map((d) => `│ ${d.padEnd(60)} │`),
    `│ ${cursor} Approve                                                     │`,
    `│   Approve ${tool} for this session                                   │`,
    "│   Deny                                                       │",
    "├──────────────────────────────────────────────────────────────┤",
    "│ ↑/↓ choose · Enter select · Ctrl+Enter/Ctrl+Q approve · Esc deny │",
    "╰──────────────────────────────────────────────────────────────╯",
    "  high Sonnet 5.5  appr",
  ].join("\n");

describe("parseApproval", () => {
  test("reads the tool, what it would do and the three choices", () => {
    const a = parseApproval(dialog("bash", ["Command: echo hello-approval"]))!;
    expect(a.tool).toBe("bash");
    expect(a.detail).toBe("Command: echo hello-approval");
    expect(a.options).toEqual(["Approve", "Approve bash for this session", "Deny"]);
  });

  test("keeps several detail lines", () => {
    expect(parseApproval(dialog("write", ["Path: /tmp/a.txt", "Content: hello"]))!.detail).toBe("Path: /tmp/a.txt\nContent: hello");
  });

  test("the id follows the tool and its detail, not the cursor or the chrome around it", () => {
    const one = parseApproval(dialog("bash", ["Command: ls"]))!;
    expect(parseApproval(dialog("bash", ["Command: ls"], ">"))!.id).toBe(one.id);
    expect(parseApproval(dialog("bash", ["Command: rm -rf x"]))!.id).not.toBe(one.id);
    expect(parseApproval(dialog("write", ["Command: ls"]))!.id).not.toBe(one.id);
  });

  test("the newest dialog on screen wins, and a half-drawn or absent one is null", () => {
    const both = `${dialog("bash", ["Command: old"])}\n${dialog("edit", ["Path: new"])}`;
    expect(parseApproval(both)!.tool).toBe("edit");
    expect(parseApproval("╭─ Allow tool: bash ─╮\n│ Command: ls │\n│ ❯ Approve │")).toBeNull();
    expect(parseApproval("just a shell prompt\n$ ")).toBeNull();
    expect(parseApproval("Allow tool: bash")).toBeNull();
  });
});

describe("approvalKeys", () => {
  const a = parseApproval(dialog("bash", ["Command: ls"]))!;

  test("approve is Ctrl+Q and deny is Esc, whatever row the cursor is on", () => {
    expect(approvalKeys(a, "approve")).toEqual(["C-q"]);
    expect(approvalKeys(a, 0)).toEqual(["C-q"]);
    expect(approvalKeys(a, "deny")).toEqual(["Escape"]);
    expect(approvalKeys(a, 2)).toEqual(["Escape"]);
  });

  test("another row is reached by moving the cursor from where it is (the list wraps, so never from 'the top'), then Enter", () => {
    expect(a.cursor).toBe(0);
    expect(approvalKeys(a, 1)).toEqual(["Down", "Enter"]);
    const moved = parseApproval(dialog("bash", ["Command: ls"]).replace("│ \u{f054} Approve ", "│   Approve ").replace("│   Approve bash for this session", "│ \u{f054} Approve bash for this session"))!;
    expect(moved.cursor).toBe(1);
    expect(approvalKeys(moved, 1)).toEqual(["Enter"]);
    expect(approvalKeys({ ...moved, options: ["Approve", "Approve for this session", "Approve in this folder", "Deny"], cursor: 3 }, 1)).toEqual(["Up", "Up", "Enter"]);
  });

  test("a choice that is not a row of this dialog is refused", () => {
    for (const bad of [3, -1, 1.5, "yes", null, undefined, "1"]) expect(approvalKeys(a, bad)).toBeNull();
    expect(choiceIndex({ ...a, options: ["Approve", "Approve for session"] }, "deny")).toBeNull();
  });
});

describe("the notification", () => {
  const a = parseApproval(dialog("bash", ["Command: git push"]))!;
  const ev = { paneId: "%4", agent: "omp", project: "em-pi", question: "", approval: a };

  test("names the tool and what it would do, with Approve and Deny buttons tied to that dialog", () => {
    const p = buildWaitPayload(ev);
    expect(p).toMatchObject({ title: "omp wants to use bash · em-pi", body: "Command: git push", kind: "needs", approvalId: a.id, tag: "finish-%4" });
    expect(p.actions!.map((x) => x.action)).toEqual(["approve", "deny", "reply"]);
    expect(p.actions![2]).toMatchObject({ type: "text", placeholder: expect.any(String) });
  });

  test("a second approval right after the first is still announced, the same one twice is not", async () => {
    const sent: string[] = [];
    const n = new Notifier(async (p) => (sent.push(p.approvalId ?? ""), 1), () => {}, () => 1000);
    const b = parseApproval(dialog("bash", ["Command: ls"]))!;
    await n.needsYou(ev);
    await n.needsYou({ ...ev, approval: b });
    expect((await n.needsYou(ev)).deduped).toBe(true);
    expect(sent).toEqual([a.id, b.id]);
  });
});

describe("a yes-or-no confirmation (rm -rf and the like)", () => {
  const confirm = (cmd: string, cursor = 0) =>
    [
      "╭─── Removing victim directory ────────────────╮",
      `│   × ${cmd}                                    │`,
      "╰──────────────────────────────────────────────╯",
      "",
      "╭─ Recursive force-remove? ────────────────────╮",
      "│                                              │",
      "│ This command will recursively and permanently delete files: │",
      "│                                              │",
      `│ ${cmd}                                       │`,
      "│                                              │",
      "│ Proceed?                                     │",
      "│                                              │",
      `│ ${cursor === 0 ? "\u{f054}" : " "} Yes                                          │`,
      `│ ${cursor === 1 ? "\u{f054}" : " "}   No                                           │`,
      "│                                              │",
      "│ ↑/↓ navigate  Enter select  Esc cancel       │",
      "│                                              │",
      "╰──────────────────────────────────────────────╯",
      "  high Sonnet 5.5  rmtest",
    ].join("\n");

  test("reads the question, the command and Yes / No", () => {
    const a = parseApproval(confirm("rm -rf /tmp/rmtest/victim"))!;
    expect(a).toMatchObject({ kind: "confirm", question: "Recursive force-remove?", options: ["Yes", "No"], cursor: 0 });
    expect(a.detail).toBe("This command will recursively and permanently delete files:\nrm -rf /tmp/rmtest/victim");
  });

  test("the id follows the command, so approving the old one cannot approve another", () => {
    expect(parseApproval(confirm("rm -rf /a"))!.id).not.toBe(parseApproval(confirm("rm -rf /b"))!.id);
    expect(parseApproval(confirm("rm -rf /a", 1))!.id).toBe(parseApproval(confirm("rm -rf /a"))!.id);
  });

  test("Yes walks to its row and presses Enter (there is no Ctrl+Q here); No is Esc", () => {
    const a = parseApproval(confirm("rm -rf /a"))!;
    expect(approvalKeys(a, "approve")).toEqual(["Enter"]);
    expect(approvalKeys(a, "deny")).toEqual(["Escape"]);
    const onNo = parseApproval(confirm("rm -rf /a", 1))!;
    expect(onNo.cursor).toBe(1);
    expect(approvalKeys(onNo, "approve")).toEqual(["Up", "Enter"]);
  });

  test("a box that merely has a question title, or lacks the footer, is not a confirmation", () => {
    expect(parseApproval("╭─ Anything here? ─╮\n│ Yes │\n│ No │\n╰──╯")).toBeNull();
    expect(parseApproval(confirm("rm -rf /a").replace("navigate  Enter select  Esc cancel", "choose"))).toBeNull();
  });

  test("the notification names the question and carries the command", () => {
    const p = buildWaitPayload({ paneId: "%4", agent: "omp", project: "em-pi", question: "", approval: parseApproval(confirm("rm -rf /a"))! });
    expect(p.title).toBe("omp asks: Recursive force-remove? · em-pi");
    expect(p.body).toContain("rm -rf /a");
  });
});

describe("only a dialog at the bottom of the screen counts", () => {
  test("the same box with a page of output under it is scrollback, not a question", () => {
    const box = dialog("bash", ["Command: ls"]);
    const output = Array.from({ length: 30 }, (_, i) => `output line ${i}`).join("\n");
    expect(parseApproval(`${box}\n${output}`)).toBeNull();
    expect(parseApproval(`${box}\n`)?.tool).toBe("bash");
  });
});

describe("Claude Code's numbered permission menu", () => {
  const R = "─".repeat(100);
  const menu = (title: string, body: string[], question: string, rows: string[], below: string[] = ["", "  ⏸ manual mode on"]) =>
    ["● Update(a.txt)", "", R, ` ${title}`, R, ...body, R, ` ${question}`, ...rows, "", " Esc to cancel · Tab to amend · ctrl+x r to report unwanted prompt", ...below].join("\n");
  const edit = menu("Edit file\n a.txt", [" 1  hi", " 2 -there", " 2 +world"], "Do you want to make this edit to a.txt?", [
    " ❯ 1. Yes",
    "   2. Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session",
    "      (shift+tab)",
    "   3. No",
  ]);

  test("reads the question, the diff, and joins a row that wrapped", () => {
    const a = parseApproval(edit)!;
    expect(a).toMatchObject({ kind: "numbered", question: "Do you want to make this edit to a.txt?", tool: "Edit file", cursor: 0 });
    expect(a.detail).toBe("Edit file\na.txt\n1  hi\n2 -there\n2 +world");
    expect(a.options).toEqual(["Yes", "Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session (shift+tab)", "No"]);
  });

  test("a row is chosen by its number, and Deny is the row that says No", () => {
    const a = parseApproval(edit)!;
    expect(approvalKeys(a, "approve")).toEqual(["1"]);
    expect(approvalKeys(a, "deny")).toEqual(["3"]);
    expect(approvalKeys(a, 1)).toEqual(["2"]);
    expect(approvalKeys(a, 3)).toBeNull();
  });

  test("the id follows what is asked, so an old notification cannot answer a newer command", () => {
    const bash = (cmd: string) => menu("Bash command", [` ${cmd}`], "Do you want to proceed?", [" ❯ 1. Yes", "   2. No"]);
    expect(parseApproval(bash("rm a"))!.id).not.toBe(parseApproval(bash("rm b"))!.id);
    expect(parseApproval(bash("rm a"))!.id).toBe(parseApproval(bash("rm a"))!.id);
  });

  test("a menu of the agent's own answers, or one with output under it, is not an approval", () => {
    expect(parseApproval(menu("Question", [], "Which database?", [" ❯ 1. Postgres", "   2. SQLite"]))).toBeNull();
    const output = Array.from({ length: 20 }, (_, i) => `output ${i}`);
    expect(parseApproval(menu("Bash command", [" ls"], "Do you want to proceed?", [" ❯ 1. Yes", "   2. No"], output))).toBeNull();
  });

  test("the notification names the question, offers no reply box (Claude Code cannot steer while denying)", () => {
    const p = buildWaitPayload({ paneId: "%4", agent: "claude", project: "em-pi", question: "", approval: parseApproval(edit)! });
    expect(p.title).toBe("claude asks: Do you want to make this edit to a.txt? · em-pi");
    expect(p.actions?.map((x) => x.action)).toEqual(["approve", "deny"]);
  });
});

// These screens are written from the Gemini CLI and opencode sources, not captured from a running agent.
describe("Gemini CLI's permission menu", () => {
  const box = (rows: string[], below: string[] = ["", "  ~/proj (main)   no sandbox   gemini-3-pro"]) =>
    ["╭────────────────────────────────────────────╮", ...rows.map((r) => `│ ${r.padEnd(42)} │`), "╰────────────────────────────────────────────╯", ...below].join("\n");
  const shell = box(["?  Shell  rm -rf build", "", "Allow execution of: 'rm'?", "● 1. Allow once", "  2. Allow for this session", "  3. No, suggest changes (esc)"]);

  test("reads the question, the command and the rows; a digit answers", () => {
    const a = parseApproval(shell)!;
    expect(a).toMatchObject({ kind: "numbered", question: "Allow execution of: 'rm'?", cursor: 0 });
    expect(a.detail).toBe("?  Shell  rm -rf build");
    expect(a.options).toEqual(["Allow once", "Allow for this session", "No, suggest changes (esc)"]);
    expect(approvalKeys(a, "approve")).toEqual(["1"]);
    expect(approvalKeys(a, "deny")).toEqual(["3"]);
    expect(approvalKeys(a, 1)).toEqual(["2"]);
  });
  test("a different command is a different dialog", () => {
    expect(parseApproval(shell.replace("rm -rf build", "rm -rf dist"))!.id).not.toBe(parseApproval(shell)!.id);
  });
  test("the same words in scrollback are not a dialog", () => {
    expect(parseApproval(shell + "\n" + Array(12).fill("more output").join("\n"))).toBeNull();
  });
  test("a list that is not an approval (no No row) is ignored", () => {
    expect(parseApproval(box(["Pick a theme?", "● 1. Allow once", "  2. Allow twice"]))).toBeNull();
  });
});

describe("opencode's permission prompt", () => {
  const prompt = (title: string, body: string[], buttons = " Allow once   Allow always   Reject ") =>
    ["", "┃  △ Permission required", `┃    ← ${title}`, ...body.map((b) => `┃      ${b}`), "┃", `┃ ${buttons}   ⇆ select  enter confirm`, "", "  build  claude-sonnet"].join("\n");
  const edit = prompt("Edit src/a.ts", ["- old line", "+ new line"]);

  test("reads what it would do and offers Allow once and Reject only; Enter allows, Esc rejects", () => {
    const a = parseApproval(edit)!;
    expect(a).toMatchObject({ kind: "buttons", question: "Allow Edit src/a.ts?", tool: "Edit src/a.ts" });
    expect(a.detail).toBe("- old line\n+ new line");
    expect(a.options).toEqual(["Allow once", "Reject"]);
    expect(approvalKeys(a, "approve")).toEqual(["Enter"]);
    expect(approvalKeys(a, "deny")).toEqual(["Escape"]);
    expect(approvalKeys(a, 5)).toBeNull();
  });
  test("the notification has Approve and Deny but no reply box, since typing would not reach opencode", () => {
    const wait = buildWaitPayload({ paneId: "%1", agent: "opencode", project: "p", question: "q", yesNo: false, approval: parseApproval(edit)! });
    expect(wait.actions?.map((x) => x.action)).toEqual(["approve", "deny"]);
  });
  test("a stage that has no buttons row (the reject reason box) is not a prompt", () => {
    expect(parseApproval("┃  △ Reject permission\n┃  Tell OpenCode what to do differently\n┃ enter confirm  esc cancel")).toBeNull();
  });
  test("what is asked sets the id", () => {
    expect(parseApproval(prompt("Edit src/b.ts", ["- old line", "+ new line"]))!.id).not.toBe(parseApproval(edit)!.id);
  });
});

describe("a confirmation wrapped to a narrow pane", () => {
  test("keeps the command's lines and joins the reason back into one sentence, without the Proceed? line", () => {
    const screen = [
      "╭─ Run this command? ───────────────────╮",
      "│                                       │",
      "│ rm -rf zz-dir2                        │",
      "│                                       │",
      "│ [core.filesystem:rm-rf-general] rm    │",
      "│ -rf is destructive and requires human │",
      "│ approval.                             │",
      "│                                       │",
      "│ Proceed?                              │",
      "│                                       │",
      "│  \u{f054} Yes                                │",
      "│    No                                 │",
      "│                                       │",
      "│ ↑/↓ navigate  Enter select  Esc cancel │",
      "│                                       │",
      "╰───────────────────────────────────────╯",
      "  high Sonnet 5.5",
    ].join("\n");
    expect(parseApproval(screen)).toMatchObject({ kind: "confirm", question: "Run this command?", detail: "rm -rf zz-dir2\n[core.filesystem:rm-rf-general] rm -rf is destructive and requires human approval." });
  });
});

describe("a dialog with more text than the panel shows", () => {
  const lines = (last: string) => [...Array.from({ length: 99 }, (_, i) => `line ${i} `.padEnd(50, "x")), last];

  test("shows a long command in full up to the cap, then says how much is left instead of stopping silently", () => {
    const a = parseApproval(dialog("bash", lines("rm -rf /important".padEnd(50, "y"))))!;
    expect(a.detail.startsWith("line 0 ")).toBe(true);
    expect(a.detail.length).toBeGreaterThan(4000);
    expect(a.detail).toMatch(/\n… \d+ more characters not shown\. Open the pane to read all of it\.$/);
    expect(a.detail).not.toContain("rm -rf /important");
  });
  test("a change in the part that is not shown still makes it a different dialog", () => {
    const id = (last: string) => parseApproval(dialog("bash", lines(last.padEnd(50, "y"))))!.id;
    expect(id("ls")).not.toBe(id("rm -rf /important"));
    expect(id("ls")).toBe(id("ls"));
  });
});
