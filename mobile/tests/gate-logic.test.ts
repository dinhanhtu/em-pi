import { describe, expect, test } from "bun:test";
import { ackGates, answerEach, answerError, answerLabel, askedLabel, expiresLabel, isAckGate, isApproveGate, selectionValid, submitLabel } from "../web/src/gateLogic.ts";
import { parseHash } from "../web/src/hash.ts";
import type { GateItem } from "../web/src/types.ts";

const makeGate = (overrides: Partial<GateItem> = {}): GateItem => ({
  id: "test-gate",
  routine: "daily",
  run: "2026-12-06",
  step: "pick",
  title: "Pick tickets",
  body: "Three open",
  options: [{ id: "PKF-1", label: "Fix login" }, { id: "PKF-2", label: "Bug" }],
  multi: true,
  min: 0,
  created: new Date().toISOString(),
  expires: null,
  status: "open",
  answer: null,
  ...overrides,
});

describe("answerError", () => {
  test("expired and not open say the question is gone", () => {
    expect(answerError("expired")).toEqual({ text: "This question expired before your answer reached it.", gone: true });
    expect(answerError("not open")).toEqual({ text: "This question was already answered or withdrawn.", gone: true });
  });

  test("anything else passes through untouched", () => {
    expect(answerError("at least 1 required")).toEqual({ text: "at least 1 required", gone: false });
  });
});

describe("selectionValid", () => {
  test("empty selection is valid when min=0", () => {
    expect(selectionValid(makeGate({ min: 0 }), new Set())).toBe(true);
  });

  test("empty selection is invalid when min=1", () => {
    expect(selectionValid(makeGate({ min: 1 }), new Set())).toBe(false);
  });

  test("two items are valid when multi=true", () => {
    expect(selectionValid(makeGate({ multi: true, min: 0 }), new Set(["PKF-1", "PKF-2"]))).toBe(true);
  });

  test("two items invalid when multi=false", () => {
    expect(selectionValid(makeGate({ multi: false, min: 0 }), new Set(["PKF-1", "PKF-2"]))).toBe(false);
  });

  test("unknown option id is invalid", () => {
    expect(selectionValid(makeGate(), new Set(["NOPE"]))).toBe(false);
  });
});

describe("submitLabel", () => {
  test("shows count when selected", () => {
    expect(submitLabel(new Set(["a", "b"]))).toBe("Send 2 selected");
  });

  test("shows Submit when nothing selected", () => {
    expect(submitLabel(new Set())).toBe("Submit");
  });
});

describe("askedLabel", () => {
  const now = Date.parse("2026-12-08T09:00:00Z");
  test("says how long the question has waited, and just now for a fresh one", () => {
    expect(askedLabel(makeGate({ created: "2026-12-08T06:55:00Z" }), now)).toBe("asked 2h ago");
    expect(askedLabel(makeGate({ created: "2026-12-08T08:59:50Z" }), now)).toBe("asked just now");
  });

  test("says nothing when the time cannot be read", () => {
    expect(askedLabel(makeGate({ created: "" }), now)).toBeNull();
  });
});

describe("expiresLabel", () => {
  test("returns null for no expiry", () => {
    expect(expiresLabel(makeGate())).toBeNull();
  });

  test("returns expired for past time", () => {
    expect(expiresLabel(makeGate({ expires: "2020-01-01T00:00:00Z" }), Date.now())).toBe("expired");
  });

  test("shows minutes when under an hour", () => {
    const now = Date.now();
    const expires = new Date(now + 25 * 60_000).toISOString();
    expect(expiresLabel(makeGate({ expires }), now)).toBe("expires in 25m");
  });

  test("shows hours and minutes", () => {
    const now = Date.now();
    const expires = new Date(now + 3 * 3_600_000 + 15 * 60_000).toISOString();
    expect(expiresLabel(makeGate({ expires }), now)).toBe("expires in 3h 15m");
  });

  test("shows only hours when minutes are zero", () => {
    const now = Date.now();
    const expires = new Date(now + 2 * 3_600_000).toISOString();
    expect(expiresLabel(makeGate({ expires }), now)).toBe("expires in 2h");
  });
});

describe("isApproveGate / isAckGate", () => {
  test("detects approve+deny gate", () => {
    const g = makeGate({ options: [{ id: "approve", label: "Approve" }, { id: "deny", label: "Deny" }], multi: false });
    expect(isApproveGate(g)).toBe(true);
    expect(isAckGate(g)).toBe(false);
  });

  test("detects ack gate", () => {
    const g = makeGate({ options: [{ id: "ok", label: "OK" }], multi: false });
    expect(isAckGate(g)).toBe(true);
    expect(isApproveGate(g)).toBe(false);
  });

  test("plain pick gate is neither", () => {
    const g = makeGate();
    expect(isApproveGate(g)).toBe(false);
    expect(isAckGate(g)).toBe(false);
  });
});

describe("hash parsing for inbox", () => {
  test("parses #/inbox", () => {
    expect(parseHash("#/inbox")).toEqual({ name: "inbox" });
  });

  test("unknown route falls back to panes, not inbox", () => {
    expect(parseHash("#/inboxstuff")).toEqual({ name: "panes" });
  });

  test("alerts route still works", () => {
    expect(parseHash("#/alerts")).toEqual({ name: "alerts" });
  });
});

describe("answerLabel", () => {
  test("only the tapped button says Sending…", () => {
    expect(answerLabel("OK", "ok", "ok")).toBe("Sending…");
    expect(answerLabel("Deny", "deny", "approve")).toBe("Deny");
    expect(answerLabel("OK", "ok", null)).toBe("OK");
  });
});

describe("ackGates", () => {
  const ok = [{ id: "ok", label: "OK" }];
  const ack = { options: ok, multi: false };
  test("keeps only open questions that ask for an OK", () => {
    const gates = [
      makeGate({ id: "a", ...ack }),
      makeGate({ id: "b", ...ack, status: "answered" }),
      makeGate({ id: "c" }),
      makeGate({ id: "d", options: [{ id: "approve", label: "Approve" }, { id: "deny", label: "Deny" }] }),
    ];
    expect(ackGates(gates).map((g) => g.id)).toEqual(["a"]);
  });
});

describe("answerEach", () => {
  test("stops at the first refusal and says why, leaving the rest unsent", async () => {
    const sent: string[] = [];
    const why = await answerEach(["a", "b", "c"], async (id) => {
      if (id === "b") throw new Error("already answered");
      sent.push(id);
    });
    expect(why).toBe("already answered");
    expect(sent).toEqual(["a"]);
  });

  test("returns null when every answer went through", async () => {
    expect(await answerEach(["a", "b"], async () => {})).toBeNull();
  });
});
