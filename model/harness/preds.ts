// A decider that replays what a model wrote elsewhere (the Kaggle run), keyed by case id. A line that is not JSON is
// handed on as the string it is, which parseDecision refuses, so it counts as invalid rather than being skipped.

import { readFileSync } from "node:fs";
import type { Decider } from "./baseline.ts";

export function fromFile(path: string): Decider {
  const by = new Map<string, unknown>();
  for (const line of readFileSync(path, "utf8").trim().split("\n")) {
    const { id, completion } = JSON.parse(line) as { id: string; completion: string };
    try {
      by.set(id, JSON.parse(completion));
    } catch {
      by.set(id, completion);
    }
  }
  return async (c) => by.get(c.id) ?? "no prediction";
}
