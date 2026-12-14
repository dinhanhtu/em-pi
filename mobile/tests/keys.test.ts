import { expect, test } from "bun:test";
import { isAllowedKey } from "../agents.ts";
import { repeatsOnHold, withMods } from "../web/src/keys.ts";

const none = { ctrl: false, alt: false };

test("Ctrl turns a letter into C-letter and Alt into M-key; keys they do not fit stay as they are", () => {
  expect(withMods("y", { ctrl: true, alt: false })).toBe("C-y");
  expect(withMods("R", { ctrl: true, alt: false })).toBe("C-r");
  expect(withMods("x", { ctrl: false, alt: true })).toBe("M-x");
  expect(withMods("Up", { ctrl: false, alt: true })).toBe("M-Up");
  expect(withMods("[", { ctrl: false, alt: true })).toBe("M-[");
  expect(withMods("BSpace", { ctrl: false, alt: true })).toBe("M-BSpace");
  expect(withMods("Tab", { ctrl: true, alt: false })).toBe("Tab");
  expect(withMods("[", { ctrl: true, alt: false })).toBe("[");
  expect(withMods("n", none)).toBe("n");
});

test("every key the buttons can build is one the server accepts", () => {
  const mods = [{ ctrl: true, alt: false }, { ctrl: false, alt: true }, { ctrl: true, alt: true }];
  for (const k of ["Escape", "Tab", "BSpace", "BTab", "Home", "End", "DC", "PageUp", "PageDown", "Left", "Right", "Up", "Down", "Enter", "y", "n", "[", "]", "C-u"]) for (const m of [none, ...mods]) expect(isAllowedKey(withMods(k, m))).toBe(true);
  // A typed letter or digit is only sent with a modifier on it.
  for (const k of ["r", "Z"]) for (const m of mods.slice(0, 2)) expect(isAllowedKey(withMods(k, m))).toBe(true);
  expect(isAllowedKey(withMods("7", mods[1]!))).toBe(true);
  expect(withMods("7", mods[0]!)).toBe("7"); // Ctrl does not fit a digit, so nothing is sent for it
});

test("movement keys repeat on a hold; keys that say something to the agent send once", () => {
  for (const k of ["Left", "Right", "Up", "Down", "BSpace", "DC", "PageUp", "PageDown"]) expect(repeatsOnHold(k)).toBe(true);
  // Enter, y, n and ^C held would flood the agent with answers; Home and End already land where they land.
  for (const k of ["Escape", "Enter", "Tab", "BTab", "Home", "End", "C-c", "C-u", "y", "n", "[", "]", "7", "r", "constructor", "toString"]) expect(repeatsOnHold(k)).toBe(false);
});
