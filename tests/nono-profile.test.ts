import { describe, expect, test } from "bun:test";
import { homedir } from "node:os";
import { resolve } from "node:path";

const dir = resolve(import.meta.dir, "../config/guard/nono");
const profile = `${dir}/em-agent.json`;
const home = homedir();

/** `nono why` answers from the resolved policy alone, so no sandbox or terminal is needed. */
function ask(args: string[]): "ALLOWED" | "DENIED" | null {
  const out = Bun.spawnSync(["nono", "why", ...args], { stdout: "pipe", stderr: "pipe" }).stdout.toString();
  return out.includes("ALLOWED") ? "ALLOWED" : out.includes("DENIED") ? "DENIED" : null;
}
const why = (path: string, op: "read" | "write") => ask(["-p", profile, "--path", path, "--op", op]);
const host = (name: string, file = profile) => ask(["-p", file, "--host", name]);

describe.skipIf(Bun.which("nono") === null)("em-agent sandbox profile", () => {
  test("credentials stay unreadable", () => {
    for (const p of [".ssh/github", ".ssh/id_ed25519", ".aws", ".config/gcloud", ".gnupg", ".docker", ".npmrc"]) {
      expect(`${p} ${why(`${home}/${p}`, "read")}`).toBe(`${p} DENIED`);
    }
  });

  test("repos are readable, but only agent state and the working tree can be written; no ssh key is readable", () => {
    expect(why(`${home}/.ssh/id_rsa_travis_vinova_com_sg`, "read")).toBe("DENIED");
    expect(why(`${home}/Develop/other-repo/Cargo.toml`, "read")).toBe("ALLOWED");
    expect(why(`${home}/Develop/other-repo/Cargo.toml`, "write")).toBe("DENIED");
    expect(why(`${home}/.omp/agent/state`, "write")).toBe("ALLOWED");
    expect(why("/etc/passwd", "write")).toBe("DENIED");
    expect(why(`${home}/.bashrc`, "write")).toBe("DENIED");
  });

  test("only listed hosts are reachable, and each agent adds its own", () => {
    expect(host("registry.npmjs.org")).toBe("ALLOWED");
    expect(host("example.com")).toBe("DENIED");
    expect(host("daily-cloudcode-pa.googleapis.com")).toBe("DENIED");
    expect(host("daily-cloudcode-pa.googleapis.com", `${dir}/em-agy.json`)).toBe("ALLOWED");
    expect(host("mcp-proxy.anthropic.com")).toBe("DENIED");
    expect(host("mcp-proxy.anthropic.com", `${dir}/em-claude.json`)).toBe("ALLOWED");
  });
});
