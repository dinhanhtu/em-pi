import { describe, expect, test } from "bun:test";
import { codeRoutes, documentedRoutes, stale, undocumented } from "../catalog/routes.ts";

const ids = (text: string) => documentedRoutes(text, "f.ts").map((e) => e.id);

describe("documentedRoutes", () => {
  test("reads method, path, body fields and the text after the colon", () => {
    const [e] = documentedRoutes('// POST /api/panes/<id>/answer {answer: "yes" | "no", note?: string}: answers a question from a button.\n', "a.ts");
    expect(e).toMatchObject({ id: "POST /api/panes/:id/answer", desc: "answers a question from a button.", danger: "confirm", source: "a.ts:1" });
    expect(e?.args).toEqual([{ name: "answer", optional: false }, { name: "note", optional: true }]);
  });

  test("a response after -> does not become an argument", () => {
    const [e] = documentedRoutes("// POST /api/x {a} -> {ok: true, extra: 1}: does the thing now.\n", "a.ts");
    expect(e?.args.map((a) => a.name)).toEqual(["a"]);
    expect(e?.desc).toBe("does the thing now.");
  });

  test("joins continuation lines of one header", () => {
    const [e] = documentedRoutes("// GET /api/x: lists the first\n// part and the second part.\n", "a.ts");
    expect(e?.desc).toBe("lists the first part and the second part.");
  });

  test("a header with two routes joined by a semicolon gives two entries", () => {
    expect(ids("// GET /api/a?x=&y=: reads a thing quickly; POST /api/a {x}: writes a thing slowly.\n")).toEqual(["GET /api/a", "POST /api/a"]);
  });

  test("query parameters are arguments", () => {
    const [e] = documentedRoutes("// GET /api/a?project=&id=: reads one thing in full.\n", "a.ts");
    expect(e?.args.map((a) => a.name)).toEqual(["project", "id"]);
  });

  test("a|b in the last segment is several routes", () => {
    expect(ids("// POST /api/r/:name/run|stop {hold?}: starts or stops a routine run.\n")).toEqual(["POST /api/r/:name/run", "POST /api/r/:name/stop"]);
  });

  test("a header that only describes its response is left for the person to describe", () => {
    expect(ids("// GET /api/x -> {ok: true, items: []}\n")).toEqual([]);
    expect(ids("// GET /api/x: (routine-draft.ts).\n")).toEqual([]);
  });

  test("only GET is safe", () => {
    const e = documentedRoutes("// GET /api/a: reads a thing quickly.\n// DELETE /api/b: removes a thing for good.\n", "a.ts");
    expect(e.map((x) => x.danger)).toEqual(["safe", "confirm"]);
  });
});

describe("codeRoutes and coverage", () => {
  const src = [
    'if (url.pathname === "/api/alerts" && req.method === "GET") {}',
    'const m = url.pathname.match(/^\\/api\\/panes\\/([^/]+)\\/(screen|send)$/);',
    '// "/api/commented" is not a route',
  ].join("\n");

  test("finds literal and regex routes, ignoring comments", () => {
    expect(codeRoutes(src)).toEqual(["/api/alerts", "/api/panes/:p/(screen|send)"]);
  });

  test("reports a route nobody described, once per alternative", () => {
    const [e] = documentedRoutes("// GET /api/alerts: lists the recent alerts pushed.\n", "a.ts");
    expect(undocumented(codeRoutes(src), [e!])).toEqual(["/api/panes/:p/screen", "/api/panes/:p/send"]);
    expect(undocumented(codeRoutes(src), [e!], ["/api/panes/:id/screen", "/api/panes/:id/send"])).toEqual([]);
  });

  test("a described route whose handler is gone is stale", () => {
    const es = documentedRoutes("// GET /api/alerts: lists the recent alerts pushed.\n// GET /api/gone: reads something that was removed.\n", "mobile/a.ts");
    expect(stale(codeRoutes(src), es, () => src).map((e) => e.id)).toEqual(["GET /api/gone"]);
  });
});
