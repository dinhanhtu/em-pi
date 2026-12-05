import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { decide, isExecTool, parseDcg, runDcg } from "../extensions/guard-dcg.ts";

const haveDcg = Bun.which("dcg") !== null;

describe("dcg verdicts", () => {
  test("parseDcg reads a decision and refuses anything else", () => {
    expect(parseDcg('{"decision":"ask","reason":"r","rule_id":"core.git:reset-hard"}')).toEqual({ decision: "ask", reason: "r", rule: "core.git:reset-hard" });
    expect(parseDcg('{"decision":"allow"}')).toEqual({ decision: "allow", reason: "", rule: null });
    for (const bad of ["", "not json", '{"decision":"maybe"}', '{"mode":"deny"}']) expect(parseDcg(bad)).toBeNull();
  });

  test("deny blocks; ask asks a person, or blocks when nobody is there; a dcg that did not answer is an ask, not an allow", () => {
    const deny = { decision: "deny", reason: "wipes root", rule: "core.filesystem:rm-rf-root-home" } as const;
    const ask = { decision: "ask", reason: "drops a table", rule: "database.postgresql:drop-table" } as const;
    expect(decide(deny, "rm -rf /", true).kind).toBe("block");
    expect(decide(ask, "psql", true).kind).toBe("confirm");
    expect(decide(ask, "psql", false).kind).toBe("block");
    expect(decide("failed", "ls", true).kind).toBe("confirm");
    expect(decide("failed", "ls", false).kind).toBe("block");
    expect(decide({ decision: "warn", reason: "careful", rule: null }, "x", true).kind).toBe("notify");
    expect(decide({ decision: "allow", reason: "", rule: null }, "ls", true).kind).toBe("allow");
  });

  test("the command tools of ai-hub and em are checked, whatever their server prefix, and lookalikes are not", () => {
    for (const n of ["ssh_run", "mcp__ai_hub_ssh_run", "mcp__project_hub_container_exec", "mcp__ai_hub_podman_exec", "mcp__ai_hub_tmux_run"]) expect(isExecTool(n)).toBe(true);
    for (const n of ["bash", "mcp__ai_hub_ssh_list_targets", "container_list", "podman_list", "mcp__ai_hub_tmux_send", "ssh_run_extra"]) expect(isExecTool(n)).toBe(false);
  });

  test("a machine without dcg is not blocked: the extension warns once and carries on", async () => {
    expect(await runDcg("ls", "/tmp", "/nonexistent/dcg")).toBe("missing");
    expect(decide("missing", "ls", false).kind).toBe("allow");
  });

  test.skipIf(!haveDcg)("the real dcg: a destructive command is not allowed, an ordinary one is, and quotes in the command do not confuse it", async () => {
    const bad = await runDcg('sh -c "rm -rf /"', "/tmp");
    expect(bad).toMatchObject({ decision: expect.stringMatching(/deny|ask/) });
    expect(await runDcg("ls -la 'a b' \"c\"", "/tmp")).toMatchObject({ decision: "allow" });
  });
});

describe("cc-safety-net's Pi extension loads against our shim", () => {
  const path = `${process.env.HOME}/Develop/guards/cc-safety-net/dist/pi/index.js`;
  test.skipIf(!existsSync(path))("it registers a tool_call handler that blocks a secret read", async () => {
    const handlers: ((e: unknown, c: unknown) => unknown)[] = [];
    const mod = (await import(path)) as { default: (pi: unknown) => void };
    mod.default({ on: (_ev: string, h: (e: unknown, c: unknown) => unknown) => handlers.push(h), registerCommand: () => {}, registerTool: () => {} });
    expect(handlers.length).toBe(1);
    const ctx = { cwd: "/tmp", sessionManager: { getSessionId: () => "t" } };
    const block = await handlers[0]!({ type: "tool_call", toolName: "bash", input: { command: "cat ~/.ssh/id_rsa" } }, ctx);
    expect(block).toMatchObject({ block: true });
    expect(await handlers[0]!({ type: "tool_call", toolName: "bash", input: { command: "ls -la" } }, ctx)).toBeUndefined();
  });
});
