import { expect, test } from "bun:test";
import { androidNotify } from "../web/src/android.ts";

test("the switch exists only inside the app, reads its state and passes changes on", () => {
  expect(androidNotify({})).toBeNull();
  expect(androidNotify({ EmPiAndroid: { notificationsOn: () => true } })).toBeNull(); // an older app without the setter
  const seen: boolean[] = [];
  const n = androidNotify({ EmPiAndroid: { notificationsOn: () => false, setNotifications: (on) => seen.push(on) } })!;
  expect(n.on).toBe(false);
  n.set(true);
  expect(seen).toEqual([true]);
});
