import { describe, expect, test } from "bun:test";
import { askPlan, parseAskForm } from "../ask-form.ts";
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

  test("a form with a text box, dropdown, swipe card or an unchoosable group is left to the terminal", () => {
    expect(form(radio("a", ["x", "y"]), '<input type="text" name="why">').supported).toBe(false);
    expect(form('<select name="s"><option>a</option></select>').supported).toBe(false);
    expect(form("<booldeck><card name='c'><p>?</p></card></booldeck>").supported).toBe(false);
    expect(form(radio("a", ["x", "y"], () => " disabled")).supported).toBe(false);
    expect(parseAskForm("<form><p>nothing to pick</p></form>").supported).toBe(false);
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
