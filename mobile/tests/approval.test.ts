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
    expect(p.actions).toEqual([{ action: "approve", title: "Approve" }, { action: "deny", title: "Deny" }]);
    expect(buildWaitPayload({ ...ev, approval: undefined, question: "ok?" }).actions).toBeUndefined();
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
