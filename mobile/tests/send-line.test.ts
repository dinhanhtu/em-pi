import { describe, expect, test } from "bun:test";
import { typeLine } from "../send-line.ts";

const RULE = "─".repeat(40);
const withBox = (box: string) => ["earlier output", RULE, box, RULE, "status line"].join("\n");

/** A pane whose box keeps the message until the Enter number `acceptAt` (1 = the first one works). */
const pane = (acceptAt: number, draw = withBox) => {
  const log: string[] = [];
  let enters = 0;
  let typed = "";
  return {
    log,
    io: {
      key: async (k: "C-u" | "Enter") => {
        log.push(k);
        if (k === "Enter" && ++enters >= acceptAt) typed = "";
      },
      text: async (t: string) => void (typed = t),
      screen: async () => draw(typed),
    },
    pause: async () => {},
  };
};

describe("typeLine", () => {
  test("an Enter the box accepts is the only one pressed", async () => {
    const p = pane(1);
    await typeLine(p.io, "see /home/travis/a.png please", p.pause);
    expect(p.log).toEqual(["C-u", "Enter"]);
  });

  test("an Enter the box dropped is pressed again until the message leaves the box", async () => {
    const p = pane(3);
    await typeLine(p.io, "see /home/travis/Screenshots/a.png and /home/travis/Screenshots/b.png", p.pause);
    expect(p.log).toEqual(["C-u", "Enter", "Enter", "Enter"]);
  });

  test("the end of a message the box wrapped mid-word still counts as unsent", async () => {
    const p = pane(2, (typed) => withBox(typed.replace(/(.{20})/g, "$1\n")));
    await typeLine(p.io, "look at /home/travis/Pictures/Screenshots/a-very-long-name.png", p.pause);
    expect(p.log).toEqual(["C-u", "Enter", "Enter"]);
  });

  test("a pane that never lets go gets a bounded number of Enters", async () => {
    const p = pane(99);
    await typeLine(p.io, "stuck message", p.pause);
    expect(p.log.filter((k) => k === "Enter")).toHaveLength(7);
  });

  test("a pane with no composer to read gets one Enter, even though its screen echoes the command", async () => {
    const p = pane(99, (typed) => `$ ${typed}\nout`);
    await typeLine(p.io, "ls /tmp", p.pause);
    expect(p.log).toEqual(["C-u", "Enter"]);
  });
});
