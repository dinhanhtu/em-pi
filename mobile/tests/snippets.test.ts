import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleSnippets } from "../snippet-routes.ts";
import { MAX_SNIPPETS, MAX_TEXT, STARTERS, SnippetStore, parseProject, parseText, useSnippets } from "../snippets.ts";

const dir = mkdtempSync(join(tmpdir(), "em-pi-snippets-"));
afterAll(() => {
  useSnippets(null);
  rmSync(dir, { recursive: true, force: true });
});

describe("parseProject", () => {
  test("a name is trimmed; empty or not text clears; absent says nothing", () => {
    expect(parseProject({ project: "  koufu-v1 " })).toBe("koufu-v1");
    expect(parseProject({ project: "" })).toBeNull();
    expect(parseProject({ project: 5 })).toBeNull();
    expect(parseProject({ project: null })).toBeNull();
    expect(parseProject({ text: "x" })).toBeUndefined();
    expect(parseProject(null)).toBeUndefined();
  });
});

describe("parseText", () => {
  test("trims, keeps line breaks, and refuses empty, over-long or non-text", () => {
    expect(parseText({ text: "  a\r\nb \n" })).toBe("a\nb");
    expect(parseText({ text: "x".repeat(MAX_TEXT) })).not.toBeNull();
    for (const bad of [{ text: "   " }, { text: "x".repeat(MAX_TEXT + 1) }, { text: 5 }, {}, null, "text"]) expect(parseText(bad)).toBeNull();
  });
});

describe("SnippetStore", () => {
  let file = "";
  beforeEach(() => {
    file = join(dir, `s-${Math.random()}.json`);
  });

  test("starts with the starters, which include the requested shortcuts", () => {
    const texts = new SnippetStore(file).list().map((s) => s.text);
    expect(texts).toEqual(STARTERS);
    for (const t of ["commit and push", "logwork 8h for this project", "check the new srs on sharepoint", "update daily report for today, create new file if needed"]) expect(texts).toContain(t);
  });

  test("add goes last, edit changes in place, remove drops one, and it all survives a restart", () => {
    const store = new SnippetStore(file);
    const mine = store.add("deploy to dev")!;
    store.edit(store.list()[0]!.id, "carry on");
    store.remove(store.list()[1]!.id);
    const again = new SnippetStore(file).list();
    expect(again[0]!.text).toBe("carry on");
    expect(again.map((s) => s.text)).not.toContain(STARTERS[1]!);
    expect(again.at(-1)).toEqual(mine);
    expect(again).toHaveLength(STARTERS.length);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  test("once the user empties the list it stays empty, and a damaged file is an empty list, not the starters", () => {
    const store = new SnippetStore(file);
    for (const s of [...store.list()]) store.remove(s.id);
    expect(new SnippetStore(file).list()).toEqual([]);
    writeFileSync(file, "{not json");
    expect(new SnippetStore(file).list()).toEqual([]);
  });

  test("move swaps with the neighbour, refuses the ends, and the order survives a restart", () => {
    const store = new SnippetStore(file);
    const [a, b, c] = store.list().map((s) => s.id);
    expect(store.move(b!, -1)).toBe(true);
    expect(store.move(b!, -1)).toBe(false);
    expect(store.move(store.list().at(-1)!.id, 1)).toBe(false);
    expect(store.move("nope", 1)).toBe(false);
    expect(new SnippetStore(file).list().slice(0, 3).map((s) => s.id)).toEqual([b!, a!, c!]);
  });

  test("move to the top keeps the others in order, refuses the first one, and survives a restart", () => {
    const topFile = join(dir, `top-${Math.random()}.json`);
    const store = new SnippetStore(topFile);
    const ids = store.list().map((s) => s.id);
    const last = ids.at(-1)!;
    expect(store.move(last, "top")).toBe(true);
    expect(store.move(last, "top")).toBe(false);
    expect(store.move("nope", "top")).toBe(false);
    expect(new SnippetStore(topFile).list().map((s) => s.id)).toEqual([last, ...ids.slice(0, -1)]);
  });

  test("a snippet can be kept for one project: set, kept on a text-only edit, cleared with null", () => {
    const store = new SnippetStore(file);
    const mine = store.add("run koufu tests", "koufu-v1")!;
    expect(new SnippetStore(file).list().at(-1)).toEqual({ id: mine.id, text: "run koufu tests", project: "koufu-v1" });
    expect(store.edit(mine.id, "run the koufu tests")!.project).toBe("koufu-v1");
    expect(store.edit(mine.id, "run the koufu tests", null)!.project).toBeUndefined();
    expect("project" in new SnippetStore(file).list().at(-1)!).toBe(false);
    expect("project" in store.add("plain")!).toBe(false);
  });

  test("unknown ids change nothing, and a full list refuses another", () => {
    const store = new SnippetStore(file);
    expect(store.edit("nope", "x")).toBeNull();
    expect(store.remove("nope")).toBe(false);
    while (store.list().length < MAX_SNIPPETS) expect(store.add(`s${store.list().length}`)).not.toBeNull();
    expect(store.add("one more")).toBeNull();
    expect(JSON.parse(readFileSync(file, "utf8"))).toHaveLength(MAX_SNIPPETS);
  });
});

describe("the snippet routes", () => {
  const call = (method: string, path: string, body?: unknown, token: string | null = "t", auth = true) => {
    const u = new URL(`http://x${path}`);
    const headers: Record<string, string> = auth && token ? { authorization: `Bearer ${token}` } : {};
    return handleSnippets(new Request(u.href, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), u, token).then((r) => r!);
  };
  beforeEach(() => useSnippets(new SnippetStore(join(dir, `r-${Math.random()}.json`))));
  const list = async () => ((await (await call("GET", "/api/snippets")).json()) as { snippets: { id: string; text: string }[] }).snippets;

  test("add, edit, remove", async () => {
    const added = (await (await call("POST", "/api/snippets", { text: "ship it" })).json()) as { snippet: { id: string } };
    expect((await list()).at(-1)!.text).toBe("ship it");
    expect((await call("PUT", `/api/snippets/${added.snippet.id}`, { text: "ship it now" })).status).toBe(200);
    expect((await list()).at(-1)!.text).toBe("ship it now");
    expect((await call("DELETE", `/api/snippets/${added.snippet.id}`)).status).toBe(200);
    expect((await list()).map((s) => s.text)).toEqual(STARTERS);
  });

  test("move reorders through the route, and a project scope is set and cleared", async () => {
    const [first, second] = await list();
    expect((await call("POST", "/api/snippets/move", { id: second!.id, by: -1 })).status).toBe(200);
    expect((await list()).slice(0, 2).map((s) => s.id)).toEqual([second!.id, first!.id]);
    expect((await call("POST", "/api/snippets/move", { id: second!.id, by: -1 })).status).toBe(409);
    expect((await call("POST", "/api/snippets/move", { id: second!.id, by: 2 })).status).toBe(400);
    expect((await call("POST", "/api/snippets/move", { id: second!.id, by: 1 }, "t", false)).status).toBe(401);
    const third = (await list())[2]!;
    expect((await call("POST", "/api/snippets/move", { id: third.id, by: "top" })).status).toBe(200);
    expect((await list())[0]!.id).toBe(third.id);
    expect((await call("POST", "/api/snippets/move", { id: third.id, by: "top" })).status).toBe(409);
    expect((await call("POST", "/api/snippets/move", { id: third.id, by: "bottom" })).status).toBe(400);
    const added = (await (await call("POST", "/api/snippets", { text: "only here", project: "em-pi" })).json()) as { snippet: { id: string; project?: string } };
    expect(added.snippet.project).toBe("em-pi");
    await call("PUT", `/api/snippets/${added.snippet.id}`, { text: "everywhere", project: null });
    expect((await list()).at(-1)).toEqual({ id: added.snippet.id, text: "everywhere" });
  });

  test("bad text is 400, an unknown id 404, and every call needs a sign-in", async () => {
    expect((await call("POST", "/api/snippets", { text: " " })).status).toBe(400);
    expect((await call("PUT", "/api/snippets/nope", { text: "x" })).status).toBe(404);
    expect((await call("DELETE", "/api/snippets/nope")).status).toBe(404);
    expect((await call("GET", "/api/snippets", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/snippets", { text: "x" }, "t", false)).status).toBe(401);
    expect((await call("DELETE", "/api/snippets/abc", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/snippets", { text: "x" }, null)).status).toBe(403);
  });
});
