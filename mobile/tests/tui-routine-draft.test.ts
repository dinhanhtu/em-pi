import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { draftRoutineChange, wordsOf } from "../tui/routine-draft.ts";
import type { RoutineFileState } from "../tui/routine-file.ts";

const state = (): RoutineFileState => ({ routine: "daily", file: "/f.yml", yaml: "name: daily\n", saved: "name: daily\n", from: 0 });

const make = (answers: object[]) => {
  const api = new Api("http://x", "t");
  const sent: { path: string; body: unknown }[] = [];
  api.post = (async (path: string, body: unknown) => (sent.push({ path, body }), { id: "d1" })) as typeof api.post;
  api.get = (async () => answers.shift()) as typeof api.get;
  return { api, sent };
};

describe("describing a change to a routine's file in the text client", () => {
  test("the note the scratch file opens with is dropped, so only the person's words are sent", () => {
    expect(wordsOf("# Say what\n\nrun at 9\nthen mail me\n# not this\n")).toBe("run at 9\nthen mail me");
    expect(wordsOf("# Say what\n\n")).toBe("");
  });

  test("the words and the text on screen go to the draft route, and a finished draft becomes an unsaved edit", async () => {
    const { api, sent } = make([{ state: "working" }, { state: "done", yaml: "name: daily\nsteps: []\n", summary: "1 step" }]);
    const s = state();
    const said: string[] = [];
    const r = await draftRoutineChange(api, s, async () => "# note\nrun at 9\n", (t) => said.push(t), 1);
    expect(sent).toEqual([{ path: "/api/routines/draft", body: { instruction: "run at 9", yaml: "name: daily\n", name: "daily" } }]);
    expect(said.length).toBe(1);
    expect(s.yaml).toBe("name: daily\nsteps: []\n");
    expect(s.saved).toBe("name: daily\n");
    expect(r).toEqual({ text: "Written: 1 step. Read it, then w saves.", bad: false });
  });

  test("a draft em does not accept yet still lands in the text, flagged, so e can fix it; a failed one leaves the text alone", async () => {
    const s = state();
    const bad = await draftRoutineChange(make([{ state: "done", yaml: "x: 1\n", problem: "no steps." }]).api, s, async () => "go", () => {}, 1);
    expect(s.yaml).toBe("x: 1\n");
    expect(bad).toEqual({ text: "Written, but em does not accept it yet: no steps. e fixes it.", bad: true });
    const t = state();
    const failed = await draftRoutineChange(make([{ state: "failed", error: "Another routine is being written." }]).api, t, async () => "go", () => {}, 1);
    expect(t.yaml).toBe("name: daily\n");
    expect(failed).toEqual({ text: "Another routine is being written.", bad: true });
  });

  test("an empty request asks nothing", async () => {
    const { api, sent } = make([]);
    const r = await draftRoutineChange(api, state(), async () => "# note\n\n", () => {}, 1);
    expect(sent).toEqual([]);
    expect(r.bad).toBe(false);
  });
});
