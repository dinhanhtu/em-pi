import { describe, expect, test } from "bun:test";
import { hookCall } from "../scripts/dcg-hook.ts";

const haveDcg = Bun.which("dcg") !== null;
const HOOK = new URL("../scripts/dcg-hook.ts", import.meta.url).pathname;

const claude = (command: string, tool = "Bash") => JSON.stringify({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: { command }, cwd: "/tmp", session_id: "t" });
const agy = (command: string) => JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: command, Cwd: "/tmp" } }, stepIdx: 1, conversationId: "t", workspacePaths: ["/tmp"] });

async function hook(stdin: string): Promise<{ stdout: string; code: number }> {
  const p = Bun.spawn(["bun", HOOK], { stdin: new TextEncoder().encode(stdin), stdout: "pipe", stderr: "ignore" });
  const [stdout, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
  return { stdout, code };
}

describe("reading the command out of a hook payload", () => {
  test("Claude Code Bash and agy run_command give the command and where it runs; other tools and bad input give null", () => {
    expect(hookCall(claude("ls -la"))).toEqual({ command: "ls -la", cwd: "/tmp" });
    expect(hookCall(agy("ls"))).toEqual({ command: "ls", cwd: "/tmp" });
    const relative = JSON.stringify({ toolCall: { name: "run_command", args: { CommandLine: "ls", Cwd: '"rel"' } }, workspacePaths: ["/work"] });
    expect(hookCall(relative)).toEqual({ command: "ls", cwd: "/work" });
    expect(hookCall(claude("Get-ChildItem", "PowerShell"))).toBeNull();
    expect(hookCall(JSON.stringify({ toolCall: { name: "view_file", args: {} } }))).toBeNull();
    expect(hookCall(claude(""))).toBeNull();
    expect(hookCall("not json")).toBeNull();
  });
});

describe("the dcg hook with the shared carve-outs", () => {
  const fence = "```";
  const heredoc = ["python3 - <<'E'", `print('''split on ${fence} are code blocks`, "x''')", "E"].join("\n");
  const tail = "cd ../../..; timeout 150 bun run typecheck 2>&1 | tail -4";

  test.skipIf(!haveDcg)("a heredoc dcg cannot parse next to more shell goes through, for Claude Code and for agy", async () => {
    const command = `${heredoc}\n${tail}`;
    const bare = Bun.spawn(["dcg"], { stdin: new TextEncoder().encode(claude(command)), stdout: "pipe", stderr: "ignore" });
    expect(await new Response(bare.stdout).text()).toContain('"permissionDecision":"ask"'); // without the wrapper dcg asks
    expect(await hook(claude(command))).toEqual({ stdout: "", code: 0 });
    expect(await hook(agy(command))).toEqual({ stdout: "", code: 0 });
  });

  test.skipIf(!haveDcg)("what dcg stops stays stopped: its own answer comes back untouched", async () => {
    const drop = `psql -c "DROP TABLE users"`;
    expect((await hook(claude(drop))).stdout).toContain('"permissionDecision":"ask"');
    expect((await hook(agy(drop))).stdout).toContain('"decision":"deny"');
    expect(await hook(claude("git reset --hard HEAD~3"))).toEqual({ stdout: "", code: 0 }); // git is no longer guarded
    expect((await hook(claude(`${heredoc}\nrm -rf ~/zz-nothing && ls`))).stdout).not.toBe("");
    expect(await hook(claude("ls"))).toEqual({ stdout: "", code: 0 });
  });

  test.skipIf(!haveDcg)("cat>file heredoc body with a variable-assembled executable is allowed by the hook; with rm -rf on the shell line it is not", async () => {
    // The body of `cat > /tmp/chain.sh <<'E' ... E` is data written to a file; it is not run by the shell.
    // dcg fires inline-launcher-unverified on it (a $VAR-assembled launcher followed by -D inside the body).
    // dcg-hook.ts must suppress that ask, and must not suppress rm -rf on the shell line after the heredoc.
    const chain = [
      "cat > /tmp/chain.sh <<'E'",
      'C="env CAP_MAX=10G CAP_HIGH=8G CAP_SWAP=2G capped direnv exec . cargo"',
      "$C clippy --all -- -D warnings",
      "$C build -p rust-cli",
      "E",
      "chmod +x /tmp/chain.sh; (nohup /tmp/chain.sh >/tmp/chain.log 2>&1 &); echo started",
    ].join("\n");
    const bare = Bun.spawn(["dcg"], { stdin: new TextEncoder().encode(claude(chain)), stdout: "pipe", stderr: "ignore" });
    expect(await new Response(bare.stdout).text()).toContain('"permissionDecision":"ask"'); // plain dcg asks
    expect(await hook(claude(chain))).toEqual({ stdout: "", code: 0 }); // hook suppresses it
    expect((await hook(claude(`${chain}\nrm -rf ~/zz-nothing`))).stdout).not.toBe(""); // shell-line removal stays
  });
});
