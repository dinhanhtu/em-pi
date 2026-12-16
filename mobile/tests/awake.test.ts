import { expect, test } from "bun:test";
import { AWAKE_IDLE_MS, keepScreenOn, type AwakeEnv } from "../web/src/awake.ts";

/** A page with no browser: tests flip visibility, fire touches and move the clock by hand. */
function page(opts: { refuse?: boolean; noApi?: boolean } = {}) {
  let visible = true;
  let held = 0;
  let requests = 0;
  const vis = new Set<() => void>();
  const act = new Set<() => void>();
  let timer: { cb: () => void; at: number } | null = null;
  let clock = 0;
  const env: AwakeEnv = {
    request: opts.noApi ? undefined : async () => {
      requests++;
      if (opts.refuse) throw new Error("NotAllowedError");
      held++;
      return { release: async () => { held--; } };
    },
    visible: () => visible,
    onVisibility: (cb) => (vis.add(cb), () => vis.delete(cb)),
    onActivity: (cb) => (act.add(cb), () => act.delete(cb)),
    setTimer: (cb, ms) => (timer = { cb, at: clock + ms }),
    clearTimer: () => { timer = null; },
  };
  return {
    env,
    get held() { return held; },
    get requests() { return requests; },
    get listeners() { return vis.size + act.size; },
    touch: () => act.forEach((f) => f()),
    show: (on: boolean) => { visible = on; vis.forEach((f) => f()); },
    wait: (ms: number) => { clock += ms; if (timer && timer.at <= clock) timer.cb(); },
  };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test("the screen is held while watching and let go on stop, with no listener left behind", async () => {
  const p = page();
  const stop = keepScreenOn(p.env);
  await settle();
  expect(p.held).toBe(1);
  stop();
  await settle();
  expect(p.held).toBe(0);
  expect(p.listeners).toBe(0);
});

test("a stop before the browser has answered does not leave the screen locked on", async () => {
  const p = page();
  keepScreenOn(p.env)();
  await settle();
  expect(p.held).toBe(0);
});

test("a quiet spell lets the screen dim; the next touch holds it again, and touches in between do not pile up locks", async () => {
  const p = page();
  keepScreenOn(p.env);
  await settle();
  p.touch();
  p.touch();
  await settle();
  expect(p.held).toBe(1);
  p.wait(AWAKE_IDLE_MS);
  await settle();
  expect(p.held).toBe(0);
  p.touch();
  await settle();
  expect(p.held).toBe(1);
});

test("a page hidden then shown asks again, and one that is hidden asks for nothing", async () => {
  const p = page();
  keepScreenOn(p.env);
  await settle();
  p.show(false); // the browser drops its own lock here
  p.show(true);
  await settle();
  expect(p.requests).toBe(2);
  const hidden = page();
  hidden.show(false);
  keepScreenOn(hidden.env);
  await settle();
  expect(hidden.requests).toBe(0);
});

test("a refused lock or a browser without the API changes nothing and throws nothing", async () => {
  const refused = page({ refuse: true });
  const stop = keepScreenOn(refused.env);
  await settle();
  refused.touch();
  await settle();
  expect(refused.held).toBe(0);
  stop();
  const none = page({ noApi: true });
  keepScreenOn(none.env)();
  expect(none.listeners).toBe(0);
});
