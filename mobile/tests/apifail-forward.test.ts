import { describe, expect, test } from "bun:test";
import { ApifailForward, type ForwardDeps, forwardMessage, reportable } from "../apifail-forward.ts";
import type { UsageEvent } from "../usage.ts";

const ev = (k: UsageEvent["k"], l: string, t = 0): UsageEvent => ({ t, k, l });

function harness(
  panes: Array<{ paneId: string; cwd: string; agent: string | null }>,
  opts: { send?: (paneId: string, text: string) => Promise<{ ok: boolean }> } = {},
) {
  const sent: Array<{ paneId: string; text: string }> = [];
  let clock = 0;
  const deps: ForwardDeps = {
    now: () => clock,
    panes: async () => panes,
    send:
      opts.send ??
      (async (paneId, text) => {
        sent.push({ paneId, text });
        return { ok: true };
      }),
  };
  const fwd = new ApifailForward(deps);
  return { fwd, sent, at: (ms: number) => (clock = ms) };
}

const empi = [{ paneId: "%1", cwd: "/home/travis/Develop/em-pi", agent: "omp" }];

describe("ApifailForward", () => {
  test("freshLabels keeps distinct server faults, dropping other kinds and expected/gateway failures", () => {
    const { fwd } = harness(empi);
    const labels = fwd.freshLabels(
      [
        ev("apifail", "GET /api/panes 500"),
        ev("tap", "Reload"), // not an apifail
        ev("apifail", "GET /api/panes 500"), // duplicate endpoint
        ev("apifail", "POST /api/reply 503"), // gateway/restart, not a handler fault
        ev("apifail", "GET /api/panes/:id/ghost 404"), // caller's, expected
        ev("apifail", "Dashboard unreachable 502"), // tunnel page during a restart
        ev("apifail", "POST /api/steward 500"),
        ev("error", "boom"), // not an apifail
      ],
      1000,
    );
    expect(labels).toEqual(["GET /api/panes 500", "POST /api/steward 500"]);
  });

  test("freshLabels caps the number of endpoints so the note stays short", () => {
    const { fwd } = harness(empi);
    const many = Array.from({ length: 8 }, (_, i) => ev("apifail", `GET /api/x${i} 500`));
    expect(fwd.freshLabels(many, 1000)).toHaveLength(5);
  });

  test("reportable forwards only genuine 5xx handler faults", () => {
    expect(reportable("GET /api/panes 500")).toBe(true);
    expect(reportable("POST /api/steward 599")).toBe(true);
    expect(reportable("Dashboard unreachable 502")).toBe(false); // restart gateway page
    expect(reportable("GET /api/x 503")).toBe(false);
    expect(reportable("GET /api/x 504")).toBe(false);
    expect(reportable("GET /api/panes/:id/console 530")).toBe(false); // Cloudflare: no tunnel connected
    expect(reportable("GET /api/panes/:id/ghost 404")).toBe(false); // caller's
    expect(reportable("POST /api/x 409")).toBe(false);
    expect(reportable("GET /api/x 401")).toBe(false);
  });

  test("note forwards one note naming the fresh endpoints to the em-pi agent pane", async () => {
    const { fwd, sent, at } = harness(empi);
    at(10_000);
    await fwd.note([ev("apifail", "GET /api/panes 500"), ev("apifail", "POST /api/reply 500")]);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.paneId).toBe("%1");
    expect(sent[0]?.text).toBe(forwardMessage(["GET /api/panes 500", "POST /api/reply 500"]));
  });

  test("note skips when no em-pi agent pane is running", async () => {
    const { fwd, sent, at } = harness([
      { paneId: "%2", cwd: "/home/travis/Develop/koufu-v1", agent: "omp" }, // other project
      { paneId: "%3", cwd: "/home/travis/Develop/em-pi", agent: null }, // em-pi but not an agent (plain shell)
    ]);
    at(10_000);
    await fwd.note([ev("apifail", "GET /api/panes 500")]);
    expect(sent).toHaveLength(0);
  });

  test("the pane walk is rate-capped: a second batch inside the gap does nothing", async () => {
    const { fwd, sent, at } = harness(empi);
    at(10_000);
    await fwd.note([ev("apifail", "GET /api/a 500")]);
    at(20_000); // < 60s later
    await fwd.note([ev("apifail", "GET /api/b 500")]); // a different endpoint, but too soon
    expect(sent).toHaveLength(1);
  });

  test("a sent endpoint is silenced for its cooldown, then reported again after it", async () => {
    const { fwd, sent, at } = harness(empi);
    at(0);
    await fwd.note([ev("apifail", "GET /api/a 500")]);
    at(5 * 60_000); // past the attempt gap, within the 30-min cooldown
    await fwd.note([ev("apifail", "GET /api/a 500")]);
    expect(sent).toHaveLength(1); // still silenced
    at(31 * 60_000); // past the cooldown
    await fwd.note([ev("apifail", "GET /api/a 500")]);
    expect(sent).toHaveLength(2);
  });

  test("a failed send is not silenced: the endpoint is retried on the next batch", async () => {
    const clock = { v: 10_000 };
    let ok = false;
    const attempts: number[] = [];
    const fwd = new ApifailForward({
      now: () => clock.v,
      panes: async () => empi,
      send: async () => {
        attempts.push(clock.v);
        return { ok };
      },
    });
    await fwd.note([ev("apifail", "GET /api/a 500")]); // send fails, so the endpoint is not silenced
    clock.v += 61_000; // past the attempt gap
    ok = true;
    await fwd.note([ev("apifail", "GET /api/a 500")]); // retried, now succeeds
    expect(attempts).toEqual([10_000, 71_000]);
  });
});

describe("forwardMessage", () => {
  test("singular vs plural wording", () => {
    expect(forwardMessage(["GET /api/a 500"])).toContain("a failed request: GET /api/a 500");
    expect(forwardMessage(["GET /api/a 500", "GET /api/b 502"])).toContain("failed requests: GET /api/a 500, GET /api/b 502");
  });
});
