import { expect, test } from "bun:test";
import { subTitles } from "../sub-titles.ts";

test("every sub-agent title at any depth is kept, empty ones are not", () => {
  const tree = [{ title: "explore", children: [{ title: "grep the logs" }, { title: "" }] }, { title: "review" }];
  expect(subTitles(tree)).toEqual(["explore", "grep the logs", "review"]);
  expect(subTitles(undefined)).toEqual([]);
});
