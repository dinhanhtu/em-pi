// With no token configured, "reachable" must not become "trusted": the server only binds loopback, and a request
// that came through the tunnel (which also connects from loopback) is not signed in.

import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindRefusal, isAuthed, requireWrite } from "../auth.ts";

const req = (headers: Record<string, string> = {}) => new Request("http://127.0.0.1:4790/api/panes", { headers });

describe("bind refusal", () => {
  test("a non-loopback bind without a token is refused with a message that says how to set one", () => {
    for (const host of ["0.0.0.0", "192.168.1.20", "::", "", "em-pi.example.com", "127.0.0.1.evil.test"]) {
      const why = bindRefusal(host, null);
      expect(why).toContain(host === "" ? "listen on " : host);
      expect(why).toContain("MOBILE_DASHBOARD_TOKEN");
      expect(why).toContain("mobile-token");
      expect(why).not.toContain("\n");
    }
  });

  test("loopback binds start without a token, and any bind starts with one", () => {
    for (const host of ["127.0.0.1", "127.0.0.2", "localhost", "LOCALHOST", "::1", "[::1]"]) expect(bindRefusal(host, null)).toBeNull();
    for (const host of ["0.0.0.0", "::", "192.168.1.20"]) expect(bindRefusal(host, "secret")).toBeNull();
  });

  test("the server process exits with that message instead of listening", async () => {
    const home = mkdtempSync(join(tmpdir(), "em-pi-no-token-"));
    const env = { PATH: process.env.PATH!, HOME: home, EM_PI_CONFIG_DIR: join(home, "cfg"), XDG_RUNTIME_DIR: home };
    const proc = Bun.spawn([process.execPath, join(import.meta.dir, "..", "server.ts"), "--port", "0", "--host", "0.0.0.0"], {
      env,
      stdout: "pipe",
      stderr: "pipe",
    });
    const timer = setTimeout(() => proc.kill(), 20_000);
    const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
    clearTimeout(timer);
    expect(code).toBe(1);
    expect(err).toContain("Refusing to listen on 0.0.0.0 without an access token");
  }, 30_000);
});

describe("no token configured", () => {
  test("a direct request from this machine is still let in, so local development keeps working", () => {
    expect(isAuthed(req(), null)).toBe(true);
  });

  test("a request through the tunnel or a proxy is not signed in", () => {
    expect(isAuthed(req({ "cf-connecting-ip": "203.0.113.9" }), null)).toBe(false);
    expect(isAuthed(req({ "x-forwarded-for": "203.0.113.9" }), null)).toBe(false);
  });

  test("writes stay disabled either way", () => {
    expect(requireWrite(req(), null)?.status).toBe(403);
    expect(requireWrite(req({ "cf-connecting-ip": "203.0.113.9" }), null)?.status).toBe(403);
  });
});
