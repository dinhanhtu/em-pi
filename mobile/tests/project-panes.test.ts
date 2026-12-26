import { describe, expect, test } from "bun:test";
import { busyPanes, projectPanes } from "../web/src/gatePanes.ts";
import type { Pane } from "../web/src/types.ts";

const busy = (paneId: string, cwd: string, status = "working") =>
  ({ paneId, cwd, agent: "omp", status, name: null, pinnedAt: null, lastChange: 0, busy: true, tool: { name: "bash", text: "go" }, activity: [], subs: [], jobs: [] }) as unknown as Pane;

describe("the agents shown under a project's row in the stats", () => {
  test("a pane counts when the folder it runs in ends with the project's name, and not for a name that only shares a prefix", () => {
    const panes = [busy("%1", "/h/Develop/em-pi"), busy("%2", "/h/Develop/em-pi-old"), busy("%3", "/h/Develop/shop")];
    expect(projectPanes(panes, "em-pi").shown.map((p) => p.paneId)).toEqual(["%1"]);
    expect(projectPanes(panes, "gone")).toEqual({ shown: [], more: 0 });
  });

  test("an idle agent with nothing to show is left out, and a third agent is counted as more", () => {
    const quiet = { ...busy("%0", "/h/em-pi", "idle"), busy: false, tool: null } as unknown as Pane;
    const three = [quiet, busy("%1", "/h/em-pi"), busy("%2", "/h/em-pi"), busy("%3", "/h/em-pi")];
    const out = projectPanes(three, "em-pi");
    expect(out.shown).toHaveLength(2);
    expect(out.more).toBe(1);
  });

  test("the Devices list takes agents from every folder, still two at most, and leaves idle ones out", () => {
    const quiet = { ...busy("%0", "/h/em-pi", "idle"), busy: false, tool: null } as unknown as Pane;
    const out = busyPanes([quiet, busy("%1", "/h/a"), busy("%2", "/h/b"), busy("%3", "/h/c")]);
    expect(out.shown.map((p) => p.paneId)).toHaveLength(2);
    expect(out.more).toBe(1);
  });
});
