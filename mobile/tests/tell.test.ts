import { describe, expect, test } from "bun:test";
import { resolveTell, type TellPane } from "../tell.ts";
import { looksLikeTell } from "../tell-verb.ts";

const panes: TellPane[] = [
  { paneId: "%1", name: "em-pi", folder: "em-pi" },
  { paneId: "%2", name: "raspberry-pi-3b", folder: "raspberry-pi-3b" },
  { paneId: "%3", name: "koufu-v1", folder: "koufu-v1" },
  { paneId: "%4", name: "koufu-v1 cms", folder: "koufu-v1" },
];

describe("resolveTell", () => {
  test("one word of a long name is enough, and 'to' is not part of the message", () => {
    const r = resolveTell("tell raspberry to run the cargo tests", panes);
    expect(r).toEqual({ kind: "match", pane: panes[1]!, text: "run the cargo tests" });
  });

  test("a name written as speech or with a colon still finds its pane", () => {
    expect(resolveTell("Tell em pi: add a row", panes, "%2")).toMatchObject({ kind: "match", pane: { paneId: "%1" }, text: "add a row" });
    expect(resolveTell("have the raspberry agent fix the sound", panes)).toMatchObject({ kind: "match", pane: { paneId: "%2" }, text: "fix the sound" });
  });

  test("'send to', 'tell to' and 'ask to' open a command, and the name may be written @em-pi or as speech", () => {
    expect(resolveTell("send to em-pi run the tests", panes)).toMatchObject({ kind: "match", pane: { paneId: "%1" }, text: "run the tests" });
    expect(resolveTell("tell to raspberry fix the sound", panes)).toMatchObject({ kind: "match", pane: { paneId: "%2" }, text: "fix the sound" });
    expect(resolveTell("ask to em pi add a row", panes, "%2")).toMatchObject({ kind: "match", pane: { paneId: "%1" }, text: "add a row" });
    expect(resolveTell("ask to @em-pi add a row", panes, "%2")).toMatchObject({ kind: "match", pane: { paneId: "%1" }, text: "add a row" });
    expect(resolveTell("Tell @raspberry to run tests", panes)).toMatchObject({ kind: "match", pane: { paneId: "%2" }, text: "run tests" });
    for (const t of ["send raspberry the logs", "send to nobody run it", "ask to see the logs", "ask to @em-pi"]) expect(resolveTell(t, panes).kind).toBe("none");
  });

  test("a command that names the pane it was typed in is not a forward", () => {
    expect(resolveTell("tell raspberry to run tests", panes, "%2")).toEqual({ kind: "self" });
  });

  test("two panes of one project are asked about, never guessed", () => {
    expect(resolveTell("tell koufu to push", panes)).toEqual({ kind: "ambiguous", names: ["koufu-v1", "koufu-v1 cms"] });
  });

  test("ordinary sentences are left alone", () => {
    for (const t of ["tell me why the build fails", "ask the user to confirm", "tell raspberry", "tell raspberry to ", "fix the raspberry sound", "tell nobody to stop"]) {
      expect(resolveTell(t, panes).kind).toBe("none");
    }
  });

  test("the cheap test used before asking the server", () => {
    expect(looksLikeTell("tell raspberry x")).toBe(true);
    expect(looksLikeTell("tell")).toBe(false);
    expect(looksLikeTell("tellraspberry x")).toBe(false);
    expect(looksLikeTell("ask to @em-pi x")).toBe(true);
    expect(looksLikeTell("send to em-pi x")).toBe(true);
    expect(looksLikeTell("send em-pi x")).toBe(false);
  });
});
