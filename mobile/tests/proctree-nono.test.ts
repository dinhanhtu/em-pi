import { expect, test } from "bun:test";
import { ProcessTree } from "../proctree.ts";

test("a supervised agent is found under the nono process, whether nono is the pane process or run from its shell", () => {
  const tree = new ProcessTree([
    { pid: 10, ppid: 1, comm: "nono" },
    { pid: 11, ppid: 10, comm: "omp" },
    { pid: 20, ppid: 1, comm: "zsh" },
    { pid: 21, ppid: 20, comm: "nono" },
    { pid: 22, ppid: 21, comm: "claude" },
    { pid: 30, ppid: 1, comm: "zsh" },
  ]);
  expect(tree.childCommOf(10, "nono")).toBe("omp");
  expect(tree.childCommOf(20, "nono")).toBe("claude");
  expect(tree.childCommOf(30, "nono")).toBeNull();
});
