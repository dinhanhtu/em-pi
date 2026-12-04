import { expect, test } from "bun:test";
import { androidNotify, androidShared, parseShared } from "../web/src/android.ts";

test("the switch exists only inside the app, reads its state and passes changes on", () => {
  expect(androidNotify({})).toBeNull();
  expect(androidNotify({ EmPiAndroid: { notificationsOn: () => true } })).toBeNull(); // an older app without the setter
  const seen: boolean[] = [];
  const n = androidNotify({ EmPiAndroid: { notificationsOn: () => false, setNotifications: (on) => seen.push(on) } })!;
  expect(n.on).toBe(false);
  n.set(true);
  expect(seen).toEqual([true]);
});

test("a share from the app keeps only its own picture URLs and drops an empty share", () => {
  const json = JSON.stringify({ text: "look", files: [{ url: "/__shared/0", type: "image/png" }, { url: "https://evil.example/x.png", type: "image/png" }, { url: "/__shared/1", type: "text/html" }, { url: "/__shared/2" }, 7] });
  expect(parseShared(json)).toEqual({ text: "look", files: [{ url: "/__shared/0", type: "image/png" }] });
  expect(parseShared('{"text":"","files":[]}')).toBeNull();
  expect(parseShared("")).toBeNull();
  expect(parseShared("not json")).toBeNull();
  expect(androidShared({})).toBeNull();
  expect(androidShared({ EmPiAndroid: { sharedPending: () => "" } })).toBeNull();
  expect(androidShared({ EmPiAndroid: { sharedPending: () => '{"text":"hi"}' } })).toEqual({ text: "hi", files: [] });
});
