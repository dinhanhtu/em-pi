import { describe, expect, test } from "bun:test";
import { handleGhost } from "../ghost-routes.ts";

describe("GET /api/panes/:id/ghost", () => {
  test("returns null for unrelated paths and non-GET requests", async () => {
    const getOther = new Request("http://localhost/api/panes/p1/other");
    expect(await handleGhost(getOther, new URL(getOther.url), "secret")).toBeNull();

    const postGhost = new Request("http://localhost/api/panes/p1/ghost", { method: "POST" });
    expect(await handleGhost(postGhost, new URL(postGhost.url), "secret")).toBeNull();
  });

  test("returns 401 when unauthenticated", async () => {
    const req = new Request("http://localhost/api/panes/%251/ghost");
    const res = await handleGhost(req, new URL(req.url), "secret");
    expect(res?.status).toBe(401);
    expect(await res?.json()).toEqual({ ok: false, error: "unauthorized" });
  });

  test("returns 400 for an invalid pane id", async () => {
    const req = new Request("http://localhost/api/panes/bad!id/ghost", {
      headers: { Authorization: "Bearer secret" },
    });
    const res = await handleGhost(req, new URL(req.url), "secret");
    expect(res?.status).toBe(400);
    expect(await res?.json()).toEqual({ ok: false, error: "Bad pane id." });
  });
});
