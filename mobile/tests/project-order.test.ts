import { describe, expect, test } from "bun:test";
import { orderProjects } from "../web/src/projectOrder.ts";
import type { Project } from "../web/src/types.ts";

const p = (name: string): Project => ({ name, git: true, open: 0 });

describe("project ordering", () => {
  test("puts recently opened projects first in most-recent order, ignoring unknown names and capping at 6", () => {
    const all = ["a", "b", "c", "d", "e", "f", "g", "h"].map(p);
    const ordered = orderProjects(all, ["g", "missing", "c", "b", "d", "e", "f", "h"]);
    expect(ordered.map((x) => `${x.recent ? "*" : ""}${x.project.name}`)).toEqual([
      "*g", "*c", "*b", "*d", "*e", "*f", "a", "h",
    ]);
  });

  test("keeps original order when nothing has been opened recently", () => {
    const all = ["em-pi", "alpha"].map(p);
    expect(orderProjects(all, []).map((x) => x.project.name)).toEqual(["em-pi", "alpha"]);
  });
});
