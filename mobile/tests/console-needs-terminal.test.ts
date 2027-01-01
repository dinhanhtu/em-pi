import { describe, expect, test } from "bun:test";
import { needsTerminal } from "../web/src/consoleLogic.ts";

describe("console sudo goes to the shell pane", () => {
  test("a sudo command word asks for a terminal, wherever it stands in the line", () => {
    for (const c of ["sudo -v", "  sudo ls", "echo 'Asdf' | sudo -S -v && just rebuild", "cd /x; sudo reboot", "(sudo true)", "FOO=1 sudo make install", "echo $(sudo cat /etc/shadow)", "ls\nsudo ls"]) {
      expect(needsTerminal(c)).toBe(true);
    }
  });

  test("words that only contain or mention sudo run in the log", () => {
    for (const c of ["ls", "echo sudo", "grep sudo /etc/group", "pseudo --help", "cat sudoers.txt", "just rebuild"]) {
      expect(needsTerminal(c)).toBe(false);
    }
  });
});
