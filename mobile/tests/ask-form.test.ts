import { describe, expect, test } from "bun:test";
import { askPlan, deckPlan, deckScreenState, parseAskForm } from "../ask-form.ts";
import { dialogShowsForm, restsOnSubmit } from "../ask-routes.ts";

const radio = (name: string, labels: string[], attr = (_: number) => "") => `<fieldset><legend>${name}?</legend>${labels.map((l, i) => `<label><input type="radio" name="${name}" value="${l}"${attr(i)}> ${l}</label>`).join("\n")}</fieldset>`;
const boxes = (name: string, labels: string[], attr = (_: number) => "") => `<fieldset><legend>${name}?</legend>${labels.map((l, i) => `<label><input type="checkbox" name="${name}" value="${l}"${attr(i)}> ${l}</label>`).join("\n")}</fieldset>`;
const form = (...parts: string[]) => parseAskForm(`<form>${parts.join("\n")}</form>`);
/** Collapses runs so a plan reads like the keys a person would press. */
const run = (keys: (string | { text: string })[]) => keys.map((k) => (typeof k === "string" ? k : `"${k.text}"`)).join(" ").replace(/(\w+)( \1)+/g, (m, k) => `${k}x${m.split(" ").length}`);

describe("parseAskForm", () => {
  test("groups radios and checkboxes by name, with the legend as the question and entities decoded", () => {
    const f = form(radio("colour", ["Red", "Green &amp; blue"]), boxes("top", ["Ham", "Corn"], (i) => (i === 1 ? " checked" : "")));
    expect(f.supported).toBe(true);
    expect(f.fields.map((x) => [x.question, x.multi, x.options.map((o) => o.label), x.options.map((o) => o.checked)])).toEqual([
      ["colour?", false, ["Red", "Green & blue"], [false, false]],
      ["top?", true, ["Ham", "Corn"], [false, true]],
    ]);
  });

  test("labels can sit outside the input, tied by for=", () => {
    const f = parseAskForm('<form><input type="radio" name="a" id="x" value="1"><label for="x">One</label><input type="radio" name="a" id="y" value="2"><label for="y">Two</label></form>');
    expect(f.fields[0]?.options.map((o) => o.label)).toEqual(["One", "Two"]);
  });

  test("a form with a dropdown, textarea, password or unnamed box, or an unchoosable group, is left to the terminal", () => {
    expect(form(radio("a", ["x", "y"]), '<input type="password" name="why">').supported).toBe(false);
    expect(form('<input type="text">').supported).toBe(false);
    expect(form('<textarea name="t"></textarea>').supported).toBe(false);
    expect(form('<select name="s"><option>a</option></select>').supported).toBe(false);
    expect(form(radio("a", ["x", "y"], () => " disabled")).supported).toBe(false);
    expect(parseAskForm("<form><p>nothing to pick</p></form>").supported).toBe(false);
  });

  test("a labelled text box is a question of its own, with the paragraph above it as the hint", () => {
    const f = parseAskForm('<form><p>I need a login code, sent to me@x.sg.</p><label>6-digit code <input type="text" name="code" pattern="[0-9]{6}"></label></form>');
    expect(f.supported).toBe(true);
    expect(f.fields).toEqual([{ question: "6-digit code", multi: false, options: [], hint: "I need a login code, sent to me@x.sg.", text: { value: "", required: false, pattern: "[0-9]{6}" } }]);
  });

  test("a text box keeps its place among the other questions and takes a label from for=", () => {
    const f = form(radio("a", ["x", "y"]), '<label for="n">Name</label><input id="n" name="n" value="Bo" required maxlength="5">', radio("b", ["p", "q"]));
    expect(f.fields.map((x) => x.question)).toEqual(["a?", "Name", "b?"]);
    expect(f.fields[1]?.text).toEqual({ value: "Bo", required: true, maxLength: 5 });
  });

  test("parses a <booldeck> swipe deck with intro, per-card labels and image alt text", () => {
    const f = parseAskForm(
      '<form><p>23 projects stale &amp; big.</p><booldeck yes="Delete" no="Keep"><card name="a"><p><b>vms</b> — 1164MB</p></card><card name="b" yes="Drop"><img src="x.png" alt="Shot"><p>old cache</p></card></booldeck></form>',
    );
    expect(f.supported).toBe(true);
    expect(f.fields).toEqual([]);
    expect(f.deck).toEqual({
      intro: "23 projects stale & big.",
      cards: [
        { name: "a", body: "vms — 1164MB", yes: "Delete", no: "Keep" },
        { name: "b", body: "[Shot]\nold cache", yes: "Drop", no: "Keep" },
      ],
    });
    expect(parseAskForm('<form><booldeck><card name="a"><p>x</p></card></booldeck><input type="text" name="why"></form>').supported).toBe(false);
    expect(parseAskForm("<form><booldeck></booldeck></form>").supported).toBe(false);
  });
});

describe("askPlan", () => {
  test("one single-choice question: top, down to the pick, Enter", () => {
    const f = form(radio("c", ["Red", "Green", "Blue"]));
    expect(run(askPlan(f, [[2]])!.keys)).toBe("Upx5 Downx2 Enter");
    expect(run(askPlan(f, [[0]])!.keys)).toBe("Upx5 Enter");
  });

  test("one multi-choice question toggles only what differs from the defaults, then Enter", () => {
    const f = form(boxes("t", ["A", "B", "C"], (i) => (i === 0 ? " checked" : "")));
    expect(run(askPlan(f, [[1, 2]])!.keys)).toBe("Upx5 Space Down Space Down Space Enter");
  });

  test("several questions walk one cursor down all rows (Other included) and rest on Submit", () => {
    const f = form(radio("c", ["Red", "Green"]), boxes("t", ["A", "B", "C"]));
    const plan = askPlan(f, [[1], [0, 2]])!;
    // rows: Red Green Other | A B C Other; Green=1, A=3, C=5; Submit=7
    expect(run(plan.keys)).toBe("Upx8 Down Space Downx2 Space Downx2 Space Downx2");
    expect(plan.submit).toEqual(["Enter"]);
    expect(plan.answered).toBe(2);
  });

  test("a radio already on the wanted option needs no key; an option named Other adds no extra row", () => {
    const f = form(radio("c", ["Red", "Other"], (i) => (i === 0 ? " checked" : "")), radio("d", ["x", "y"]));
    expect(run(askPlan(f, [[0], [1]])!.keys)).toBe("Upx6 Downx3 Space Downx2");
  });

  test("disabled options are not rows and cannot be picked", () => {
    const f = form(radio("c", ["Red", "Green", "Blue"], (i) => (i === 1 ? " disabled" : "")), radio("d", ["x", "y"]));
    expect(askPlan(f, [[1], [0]])).toBeNull();
    expect(run(askPlan(f, [[2], [0]])!.keys)).toBe("Upx7 Down Space Downx2 Space Downx3");
  });

  test("a typed answer: cursor to the Other row, Space opens the box, the text, Enter keeps it", () => {
    const one = form(radio("c", ["Red", "Green"]));
    // a lone question: that Enter also submits, so none follows
    expect(run(askPlan(one, [[]], ["Medium"])!.keys)).toBe("Upx4 Downx2 Space \"Medium\" Enter");
    const f = form(radio("c", ["Red", "Green"]), boxes("t", ["A", "B"]));
    // rows: Red Green Other | A B Other; Enter on the typed answer moves the cursor to the next question (row 3), Submit is 6
    const plan = askPlan(f, [[], [0]], ["purple", null])!;
    expect(run(plan.keys)).toBe("Upx7 Downx2 Space \"purple\" Enter Space Downx3");
    expect(plan.submit).toEqual(["Enter"]);
    expect(plan.answered).toBe(2);
    // a multi-choice question takes the typed answer on top of its ticks, and it is last, then rests on Submit
    expect(run(askPlan(f, [[1], [0]], [null, "olives"])!.keys)).toBe("Upx7 Down Space Downx2 Space Downx2 Space \"olives\" Enter");
  });

  test("a lone text box is typed into and submitted by Enter, with no cursor moves", () => {
    const f = parseAskForm('<form><label>Code <input name="c" pattern="[0-9]{6}"></label></form>');
    const plan = askPlan(f, [[]], ["123456"])!;
    expect(run(plan.keys)).toBe('"123456" Enter');
    expect(plan.submit).toEqual([]);
    expect(plan.answered).toBeNull();
  });

  test("a box holding a value is cleared first, and left alone when the value stands", () => {
    const f = parseAskForm('<form><label>Name <input name="n" value="Bo"></label></form>');
    expect(run(askPlan(f, [[]], ["Cy"])!.keys)).toBe('End C-u "Cy" Enter');
    expect(run(askPlan(f, [[]], [""])!.keys)).toBe("End C-u Enter");
    expect(run(askPlan(f, [[]])!.keys)).toBe("Enter");
  });

  test("a value the box would refuse is not sent", () => {
    const f = parseAskForm('<form><label>Code <input name="c" pattern="[0-9]{6}" required></label></form>');
    expect(askPlan(f, [[]], ["12345"])).toBeNull();
    expect(askPlan(f, [[]], ["12345a"])).toBeNull();
    expect(askPlan(f, [[]])).toBeNull();
    expect(askPlan(f, [[0]], ["123456"])).toBeNull();
  });

  test("a box among choices is one row on the cursor's walk, and an empty optional box is not counted answered", () => {
    const f = form(radio("a", ["x", "y"]), '<label>Why <input name="w"></label>', radio("b", ["p", "q"]));
    const plan = askPlan(f, [[0], [], [1]], [null, "so", null])!;
    expect(run(plan.keys)).toBe('Upx8 Space Downx3 "so" Downx2 Space Downx2');
    expect(plan.answered).toBe(3);
    expect(askPlan(f, [[0], [], [1]], [null, "", null])!.answered).toBe(2);
  });

  test("a lone multi-choice question still needs Enter on Submit after its typed answer", () => {
    const f = form(boxes("t", ["A", "B"]));
    expect(run(askPlan(f, [[]], ["olives"])!.keys)).toBe("Upx4 Downx2 Space \"olives\" Enterx2");
  });

  test("typed text is tidied, and refused where there is no Other row or it is ambiguous", () => {
    const f = form(radio("c", ["Red", "Green"]), radio("d", ["x", "y"]));
    expect(run(askPlan(f, [[0], []], [null, "  a\n b  "])!.keys)).toContain('"a b"');
    expect(run(askPlan(f, [[0], [1]], [null, "   "])!.keys)).not.toContain('"');
    expect(askPlan(f, [[0], [1]], [null, "text"])).toBeNull(); // a radio answered both ways
    expect(askPlan(f, [[0], []], [null, "x".repeat(301)])).toBeNull();
    expect(askPlan(f, [[0], []], [null, 5])).toBeNull();
    expect(askPlan(f, [[0], []], ["only one"])).toBeNull();
    const own = form(radio("c", ["Red", "Other"]));
    expect(askPlan(own, [[]], ["typed"])).toBeNull(); // an option already says Other: no extra row
  });

  test("answers that do not fit the form are refused", () => {
    const f = form(radio("c", ["Red", "Green"]), boxes("t", ["A", "B"]));
    for (const bad of [[[0]], [[0], []], [[0, 1], [0]], [[2], [0]], [[-1], [0]], [["0"], [0]], [[0], [0, 0]], "x", []]) expect(askPlan(f, bad)).toBeNull();
    expect(askPlan({ fields: [], supported: false }, [])).toBeNull();
  });
});

describe("reading the terminal", () => {
  const ask = { id: "a", form: form(radio("Pick a colour for the test", ["Red", "Green"])) };
  const box = (q: string, tail = "") => `╭─ Ask · 0 of 2 answered ───╮\n│ ${q} │\n│ ❯ ○ Red │\n${tail}`;

  test("the dialog is this form's when the box is up and its first question shows, however it wraps", () => {
    expect(dialogShowsForm(box("Pick a colour for the test?"), ask)).toBe(true);
    expect(dialogShowsForm(box("Pick a colour │\n│ for the test?"), ask)).toBe(true);
    expect(dialogShowsForm(box("Which storage?"), ask)).toBe(false);
    expect(dialogShowsForm("Pick a colour for the test?\n> ", ask)).toBe(false);
  });

  test("after the picks, every answer is counted and the cursor rests on Submit", () => {
    expect(restsOnSubmit(box("q", "│ ❯ Submit │"), 0, 2)).toBe(true);
    expect(restsOnSubmit(box("q", "│   Submit │"), 0, 2)).toBe(false);
    expect(restsOnSubmit(box("q", "│ ❯ Submit │"), 1, 2)).toBe(false);
  });
});

describe("booldeck screen state and keys", () => {
  const deck = parseAskForm('<form><booldeck yes="Delete" no="Keep"><card name="a"><p>a</p></card><card name="b"><p>b</p></card><card name="c"><p>c</p></card></booldeck></form>').deck!;
  const cardScreen = [
    "╭─ Ask · 2 of 3 ────────────────╮",
    "│ ✕ Keep  a                     │",
    "│ ┌───────────────────────────┐ │",
    "│ │ b                         │ │",
    "│ └───────────────────────────┘ │",
    "│ ✎ wait for md summary         │",
    "│ ● ◉ ○                         │",
    "│ ← Keep · → Delete · ↑ note · s skip · ↓ back │",
    "╰───────────────────────────────╯",
  ].join("\n");
  const doneScreen = [
    "╭─ Ask · 3 of 3 ────────────────╮",
    "│ That's every card             │",
    "│ 1 Delete · 1 Keep · 1 skipped │",
    "│ Enter send · ↓ back           │",
    "╰───────────────────────────────╯",
  ].join("\n");

  test("reads current card index, previous verdict, saved note, and summary screen", () => {
    expect(deckScreenState(cardScreen, 3)).toEqual({
      index: 1,
      total: 3,
      done: false,
      note: "wait for md summary",
      previous: "✕ Keep  a",
    });
    expect(deckScreenState(doneScreen, 3)).toEqual({
      index: 3,
      total: 3,
      done: true,
      tally: "1 Delete · 1 Keep · 1 skipped",
    });
    expect(deckScreenState("╭─ Ask · 2 of 3 ─╮\n│ b │\n╰──╯", 3)).toBeNull(); // collapsed/hidden bar has no footer
  });

  test("plans right/left/skip/back/submit and optional note replacement", () => {
    const s = deckScreenState(cardScreen, 3)!;
    expect(deckPlan(deck, s, "yes")).toEqual(["Right"]);
    expect(deckPlan(deck, s, "no")).toEqual(["Left"]);
    expect(deckPlan(deck, s, "skip")).toEqual([{ text: "s" }]);
    expect(deckPlan(deck, s, "back")).toEqual(["Down"]);
    expect(deckPlan(deck, s, "submit")).toBeNull();
    expect(deckPlan(deck, s, "yes", "  save\nfirst ")).toEqual(["Up", "C-u", { text: "save first" }, "Enter", "Right"]);
    const d = deckScreenState(doneScreen, 3)!;
    expect(deckPlan(deck, d, "submit")).toEqual(["Enter"]);
    expect(deckPlan(deck, d, "back")).toEqual(["Down"]);
    expect(deckPlan(deck, d, "yes")).toBeNull();
  });
});
