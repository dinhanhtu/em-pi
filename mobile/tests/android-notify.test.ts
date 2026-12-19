import { expect, test } from "bun:test";
import { androidNotify, androidPrefs, androidShared, clearShared, parseShared } from "../web/src/android.ts";
import { fakeApp } from "./app-port.ts";

test("the switch exists only inside the app, reads its state and passes changes on", async () => {
  expect(androidNotify({})).toBeNull();
  const app = fakeApp({ "notify.get": () => false });
  const n = androidNotify(app.env)!;
  expect(await n.get()).toBe(false);
  n.set(true);
  expect(app.sent.at(-1)).toEqual({ op: "notify.set", args: [true] });
});

test("the choices come back with defaults filled in, and are saved as JSON", async () => {
  expect(androidPrefs({})).toBeNull();
  const app = fakeApp({ "prefs.get": () => '{"idle":false}' });
  const p = androidPrefs(app.env)!;
  expect(await p.get()).toEqual({ finish: true, needs: true, idle: false, quiet: null });
  p.set({ finish: false, needs: true, idle: true, quiet: null });
  expect(app.sent.at(-1)).toEqual({ op: "prefs.set", args: ['{"finish":false,"needs":true,"idle":true,"quiet":null}'] });
  expect(await androidPrefs(fakeApp({ "prefs.get": () => "" }).env)!.get()).toEqual({ finish: true, needs: true, idle: true, quiet: null });
});

test("a share from the app keeps only its own picture URLs and drops an empty share", async () => {
  const json = JSON.stringify({ text: "look", files: [{ url: "/__shared/0", type: "image/png" }, { url: "https://evil.example/x.png", type: "image/png" }, { url: "/__shared/1", type: "text/html" }, { url: "/__shared/2" }, 7] });
  expect(parseShared(json)).toEqual({ text: "look", files: [{ url: "/__shared/0", type: "image/png" }] });
  expect(parseShared('{"text":"","files":[]}')).toBeNull();
  expect(parseShared("")).toBeNull();
  expect(parseShared("not json")).toBeNull();
  expect(await androidShared({})).toBeNull();
  expect(await androidShared(fakeApp({ "shared.pending": () => "" }).env)).toBeNull();
  expect(await androidShared(fakeApp({ "shared.pending": () => '{"text":"hi"}' }).env)).toEqual({ text: "hi", files: [] });
  const app = fakeApp({});
  clearShared(app.env);
  expect(app.sent.at(-1)).toEqual({ op: "shared.clear", args: [] });
});

test("an app that refuses a request is a rejection, not a hang", async () => {
  const app = fakeApp({ "notify.get": () => { throw new Error("Not allowed."); } });
  await expect(androidNotify(app.env)!.get()).rejects.toThrow("Not allowed.");
  expect(await androidShared(fakeApp({ "shared.pending": () => { throw new Error("no"); } }).env)).toBeNull();
});
