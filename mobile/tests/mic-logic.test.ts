import { describe, expect, test } from "bun:test";
import { micLabel, micTapAction } from "../web/src/micLogic.ts";

describe("mic button taps", () => {
  test("only an idle mic starts, only a recording one stops", () => {
    expect(micTapAction("idle")).toBe("start");
    expect(micTapAction("rec")).toBe("stop");
  });

  test("taps while the microphone is opening or the clip is sent are ignored", () => {
    expect(micTapAction("start")).toBe("wait");
    expect(micTapAction("work")).toBe("wait");
  });

  test("the opening state is named for screen readers", () => {
    expect(micLabel("start")).toBe("Starting the microphone");
    expect(micLabel("idle")).toBe("Record a voice message");
  });
});
