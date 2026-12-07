import { describe, expect, test } from "bun:test";
import { briefText, handoverCommand, handoverPrompt, isHandoverTo } from "../handover.ts";
import { handleHandover } from "../handover-routes.ts";

const FILE = "/home/u/.cache/em-pi/handovers/omp-0198aaaa-agy-1.md";

describe("handover commands", () => {
  test("the prompt is one line that names the brief, so it types into a prompt as is", () => {
    const p = handoverPrompt("omp", FILE);
    expect(p).toContain(FILE);
    expect(p).not.toContain("\n");
  });

  test("omp and agy start with full permissions and the prompt as a single quoted argument", () => {
    const omp = handoverCommand("omp", FILE, "agy");
    const agy = handoverCommand("agy", FILE, "omp");
    expect(omp.startsWith("omp --approval-mode=yolo '")).toBe(true);
    expect(agy.startsWith("agy --dangerously-skip-permissions -i '")).toBe(true);
    // --add-dir would make agy file the conversation under the brief's folder instead of the project
    expect(agy).not.toContain("--add-dir");
  });

  test("a path with a quote cannot end the argument early", () => {
    expect(handoverCommand("omp", "/tmp/it's.md", "agy")).toContain(`it'\\''s.md`);
  });

  test("the brief says where it came from and tells the agent to check the folder", () => {
    const b = briefText("omp", "abc", "/work/x", "### You\n\nfix it\n", new Date("2026-12-07T10:00:00Z"));
    expect(b).toContain("Session abc in /work/x, handed over 2026-12-07 10:00 UTC");
    expect(b).toContain("git status");
    expect(b.endsWith("### You\n\nfix it\n\n")).toBe(true);
  });
});

describe("/api/sessions/:id/handover", () => {
  const call = (body: unknown, headers: Record<string, string> = { authorization: "Bearer tok" }) => {
    const url = new URL("http://x/api/sessions/0198aaaa-bbbb-7000-8000-123456789abc/handover");
    return handleHandover(new Request(url.href, { method: "POST", headers, body: JSON.stringify(body) }), url, "tok");
  };

  test("only omp and agy are targets", () => {
    expect(["omp", "agy"].every(isHandoverTo)).toBe(true);
    expect(["claude", "", 1, null].some(isHandoverTo)).toBe(false);
  });

  test("needs the token and a valid target before anything starts", async () => {
    expect((await call({ to: "agy" }, {}))!.status).toBe(401);
    expect((await call({ to: "claude" }))!.status).toBe(400);
    expect((await call({}))!.status).toBe(400);
  });

  test("a session that does not exist is a 404, not a new window", async () => {
    expect((await call({ to: "agy" }))!.status).toBe(404);
  });
});
