import { describe, expect, test } from "bun:test";
import { editHint } from "../tui/edit-rows.ts";
import { newMacros } from "../tui/line-edit.ts";
import { run } from "./line-run.ts";

describe("q records and @ plays macros", () => {
  test("a recorded command runs again, with a count, and @@ runs the last macro", () => {
    expect(run("esc 0 q a d w q @ a", "a b c d").t).toBe("c d");
    expect(run("esc 0 q a x q 3 @ a", "abcdef").t).toBe("ef");
    expect(run("esc 0 q a x q @ a @ @", "abcdef").t).toBe("def");
  });

  test("typed text, Esc and a quick jk are recorded; a q typed as text is text", () => {
    expect(run("esc q a A ! esc q @ a", "ab").t).toBe("ab!!");
    expect(run("esc q a A x j k q @ a", "ab").t).toBe("abxx");
    expect(run("esc q a i q esc q @ a", "hi").t).toBe("hqqi");
  });

  test("a macro recorded while another plays holds what that played", () => {
    expect(run("esc 0 q a x q q b @ a @ a q @ b", "abcdefghij").t).toBe("fghij");
  });

  test("macros outlive the box they were recorded in; an unknown register cancels", () => {
    const macros = newMacros();
    run("esc 0 q a x q", "abc", "", macros);
    expect(run("esc 0 @ a", "xyz", "", macros).t).toBe("yz");
    expect(run("esc 0 q Q x", "abc").t).toBe("bc");
    expect(run("esc 0 @ z x", "abc").t).toBe("bc");
  });

  test("the hint says a macro is being recorded", () => {
    expect(editHint(run("esc q a", "x").ed)).toContain("RECORDING @a");
    expect(editHint(run("esc q a q", "x").ed)).not.toContain("RECORDING");
  });
});
