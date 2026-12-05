import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { resolve } from "node:path";

const profile = resolve(import.meta.dir, "../config/guard/nono/em-agent.json");
const home = homedir();

/** `nono why` answers from the resolved policy alone, so no sandbox or terminal is needed. */
function why(path: string, op: "read" | "write"): "ALLOWED" | "DENIED" | null {
  const r = Bun.spawnSync(["nono", "why", "-p", profile, "--path", path, "--op", op], { stdout: "pipe", stderr: "pipe" });
  const out = r.stdout.toString();
  return out.includes("ALLOWED") ? "ALLOWED" : out.includes("DENIED") ? "DENIED" : null;
}

describe.skipIf(Bun.which("nono") === null)("em-agent sandbox profile", () => {
  test("credentials stay unreadable", () => {
    for (const p of [".ssh/github", ".ssh/id_ed25519", ".aws", ".config/gcloud", ".gnupg", ".docker", ".npmrc"]) {
      expect(`${p} ${why(`${home}/${p}`, "read")}`).toBe(`${p} DENIED`);
    }
  });

  test("the one git key and the repos are readable, but only agent state and the working tree can be written", () => {
    expect(why(`${home}/.ssh/id_rsa_travis_vinova_com_sg`, "read")).toBe("ALLOWED");
    expect(why(`${home}/Develop/other-repo/Cargo.toml`, "read")).toBe("ALLOWED");
    expect(why(`${home}/Develop/other-repo/Cargo.toml`, "write")).toBe("DENIED");
    expect(why(`${home}/.omp/agent/state`, "write")).toBe("ALLOWED");
    expect(why("/etc/passwd", "write")).toBe("DENIED");
    expect(why(`${home}/.bashrc`, "write")).toBe("DENIED");
  });
});
