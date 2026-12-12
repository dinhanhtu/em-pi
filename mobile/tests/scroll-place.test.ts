import { describe, expect, test } from "bun:test";
import { landing, placeOf, rememberPlace } from "../web/src/scrollMemory.ts";

describe("scroll place memory", () => {
  test("a list hands back the place it was left at", () => {
    rememberPlace("panes", 820);
    expect(placeOf("panes")).toBe(820);
  });

  test("a list nobody scrolled asks for nothing", () => {
    expect(placeOf("sessions")).toBe(0);
  });

  test("a place is held per list, not shared between them", () => {
    rememberPlace("inbox", 300);
    rememberPlace("projects", 90);
    expect(placeOf("projects")).toBe(90);
    expect(placeOf("inbox")).toBe(300);
  });

  test("a bounce above the top, or no signal at all, is the top of the list", () => {
    rememberPlace("alerts", -40);
    expect(placeOf("alerts")).toBe(0);
    rememberPlace("alerts", Number.NaN);
    expect(placeOf("alerts")).toBe(0);
    rememberPlace("alerts", 400);
    rememberPlace("alerts", Number.POSITIVE_INFINITY);
    expect(placeOf("alerts")).toBe(0);
  });

  test("a place below the whole number is that number, so two reads of one place agree", () => {
    rememberPlace("tasks", 240.6);
    expect(placeOf("tasks")).toBe(240);
  });
});

describe("landing in a list that changed while you were away", () => {
  test("a list the same length lands where it was left", () => {
    expect(landing(800, 4000, 500)).toBe(800);
  });

  test("a list that got shorter lands at its bottom, never past it", () => {
    // A pane closed while it was being read, so the list is 300 tall instead of 4000.
    expect(landing(800, 800, 500)).toBe(300);
    expect(landing(800, 500, 500)).toBe(0);
  });

  test("a list still loading its rows is only as tall as the screen, so nothing is asked for yet", () => {
    expect(landing(800, 500, 500)).toBe(0);
  });

  test("a place above the top is the top", () => {
    expect(landing(-10, 4000, 500)).toBe(0);
  });

  test("a fractional place never asks for a pixel that is not there", () => {
    expect(landing(800.9, 1300, 500)).toBe(800);
  });
});
