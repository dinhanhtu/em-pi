import { describe, expect, test } from "bun:test";
import { detachedCommand, inService } from "../detach.ts";
import { isRoutineStep } from "../../extensions/em-mobile-notify.ts";

const SERVICE = "0::/user.slice/user-1000.slice/user@1000.service/app.slice/em-pi-mobile.service\n";
const SCOPE = "0::/user.slice/user-1000.slice/user@1000.service/app.slice/tmux-spawn-14ee.scope\n";

describe("a routine started from the dashboard", () => {
  test("inside the service it gets a scope of its own; from a terminal, in a test or without systemd-run it runs as it is", () => {
    const which = () => "/run/current-system/sw/bin/systemd-run";
    expect(inService(SERVICE)).toBe(true);
    expect(inService("0::/user.slice/user-1000.slice/user@1000.service/app.slice/em-pi-mobile.service/sub\n")).toBe(true);
    expect(inService(SCOPE)).toBe(false);
    expect(inService("")).toBe(false);
    expect(detachedCommand("em", ["routine", "run", "x"], SERVICE, which)).toEqual(["/run/current-system/sw/bin/systemd-run", ["--user", "--scope", "--quiet", "--collect", "--", "em", "routine", "run", "x"]]);
    expect(detachedCommand("em", ["routine", "run", "x"], SCOPE, which)).toEqual(["em", ["routine", "run", "x"]]);
    expect(detachedCommand("em", ["routine", "run", "x"], SERVICE, () => null)).toEqual(["em", ["routine", "run", "x"]]);
  });
});

describe("the finish push", () => {
  test("a routine's step does not send one; a plain omp run does", () => {
    expect(isRoutineStep({ EM_ROUTINE: "koufu-daily-tasks" })).toBe(true);
    expect(isRoutineStep({})).toBe(false);
    expect(isRoutineStep({ EM_ROUTINE: "" })).toBe(false);
  });
});
