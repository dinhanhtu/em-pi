import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitDetail, commitFileDiff, listLog, parseNameStatus } from "../git-log.ts";
import { cleanQuery, filterArgs, parseLogFilter } from "../git-log-filter.ts";
import { activeFilters, commitAge, logQuery, NO_FILTER, noMatch } from "../web/src/git.ts";

let dir = "";
let empty = "";
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_SYSTEM };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
const sh = (cwd: string, ...args: string[]) => {
  const p = Bun.spawnSync(["git", "-C", cwd, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
  if (p.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
  return p.stdout.toString().trim();
};
const put = (name: string, text: string) => writeFileSync(join(dir, name), text);
const commit = (msg: string) => {
  sh(dir, "add", "-A");
  sh(dir, "commit", "-q", "-m", msg);
  return sh(dir, "rev-parse", "HEAD");
};
const init = (d: string) => {
  sh(d, "init", "-q", "-b", "main");
  sh(d, "config", "user.email", "t@example.com");
  sh(d, "config", "user.name", "Tess");
};

let first = "";
let second = "";
let merge = "";

beforeAll(() => {
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  process.env.GIT_CONFIG_SYSTEM = "/dev/null";
  dir = mkdtempSync(join(tmpdir(), "empi-glog-"));
  empty = mkdtempSync(join(tmpdir(), "empi-glog-empty-"));
  init(dir);
  init(empty);
  put("a.txt", "one\ntwo\nthree\nfour\nfive\n");
  put("*", "glob\n");
  first = commit("first: add a");
  sh(dir, "mv", "a.txt", "b.txt");
  put("b.txt", "one\ntwo\nthree\nfour\nfive\nsix\n");
  rmSync(join(dir, "*"));
  second = commit("second: rename a to b\n\nBody line one.\nBody line two.");
  sh(dir, "tag", "v1");
  sh(dir, "switch", "-q", "-c", "side");
  put("side.txt", "side\n");
  commit("side work");
  sh(dir, "switch", "-q", "main");
  put("main.txt", "main\n");
  commit("main work");
  sh(dir, "merge", "-q", "--no-ff", "-m", "merge side", "side");
  merge = sh(dir, "rev-parse", "HEAD");
});
afterAll(() => {
  restore("GIT_CONFIG_GLOBAL", saved.global);
  restore("GIT_CONFIG_SYSTEM", saved.system);
  rmSync(dir, { recursive: true, force: true });
  rmSync(empty, { recursive: true, force: true });
});

describe("git history for a pane's project", () => {
  test("pages the log newest first and says whether older commits remain", async () => {
    const p1 = await listLog(dir, 0, 2);
    expect(p1.commits.map((c) => c.subject)).toEqual(["merge side", "main work"]);
    expect(p1.more).toBe(true);
    const p2 = await listLog(dir, 2, 10);
    expect(p2.commits.map((c) => c.subject)).toEqual(["side work", "second: rename a to b", "first: add a"]);
    expect(p2.more).toBe(false);
    expect(p1.commits[0]).toMatchObject({ hash: merge, author: "Tess" });
    expect(p1.commits[0]!.short).toBe(merge.slice(0, p1.commits[0]!.short.length));
    expect(Number.isNaN(Date.parse(p1.commits[0]!.date))).toBe(false);
  });

  test("names the branches and tags a commit carries", async () => {
    const all = (await listLog(dir, 0, 10)).commits;
    expect(all[0]!.refs).toContain("HEAD -> main");
    expect(all.find((c) => c.subject.startsWith("second"))!.refs).toContain("tag: v1");
  });

  test("a repository without commits has an empty log, and a limit past the cap is clamped", async () => {
    expect(await listLog(empty, 0, 30)).toEqual({ commits: [], more: false });
    expect((await listLog(dir, 0, 100000)).commits).toHaveLength(5);
  });

  test("a commit lists its files with renames and deletions, and its body", async () => {
    const d = (await commitDetail(dir, second))!;
    expect(d.subject).toBe("second: rename a to b");
    expect(d.body).toBe("Body line one.\nBody line two.");
    expect(d.files).toEqual(expect.arrayContaining([{ path: "b.txt", from: "a.txt", status: "R" }, { path: "*", status: "D" }]));
    expect((await commitDetail(dir, first))!.files.map((f) => f.path).sort()).toEqual(["*", "a.txt"]);
  });

  test("a merge shows what it brought in against its first parent", async () => {
    expect((await commitDetail(dir, merge))!.files).toEqual([{ path: "side.txt", status: "A" }]);
  });

  test("only a hash of a commit in this repository is accepted, so a ref or option cannot be smuggled in", async () => {
    for (const bad of ["main", "HEAD", "--all", "v1", "../x", "", "zzzzzzz", "deadbeefdeadbeef"]) expect(await commitDetail(dir, bad)).toBeNull();
    expect(await commitDetail(dir, second.slice(0, 8))).toMatchObject({ hash: second });
  });

  test("a file's change in a commit is shown only for a path the commit lists, read literally", async () => {
    const r = await commitFileDiff(dir, second, "b.txt");
    expect(r.ok && r.diff).toContain("+six");
    expect(await commitFileDiff(dir, second, "side.txt")).toMatchObject({ ok: false });
    expect(await commitFileDiff(dir, second, "nope.txt")).toMatchObject({ ok: false });
    // "*" is a real file name here: it must show only that file, not every file as a glob would.
    const star = await commitFileDiff(dir, first, "*");
    expect(star.ok && star.diff).toContain("+glob");
    expect(star.ok && star.diff).not.toContain("a.txt");
    expect(await commitFileDiff(dir, "main", "b.txt")).toMatchObject({ ok: false });
  });

  test("parses --name-status -z for adds, renames and copies", () => {
    expect(parseNameStatus("A\0x\0R100\0old\0new\0M\0y\0")).toEqual([{ path: "x", status: "A" }, { path: "new", from: "old", status: "R" }, { path: "y", status: "M" }]);
    expect(parseNameStatus("")).toEqual([]);
  });

  test("a commit's age reads as time ago when recent and as a date when old", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(commitAge("2026-12-05T09:00:00Z", now)).toBe("3h ago");
    expect(commitAge("2026-01-02T09:00:00+07:00", now)).toBe("2026-01-02");
    expect(commitAge("garbage", now)).toBe("");
  });

  describe("searching commits", () => {
    let sdir = "";
    beforeAll(() => {
      sdir = mkdtempSync(join(tmpdir(), "empi-gsearch-"));
      init(sdir);
      let tick = Date.parse("2026-01-01T00:00:00Z") / 1000;
      // One second apart, so the order is the commit time's and not a tie.
      const add = (file: string, msg: string, author?: string) => {
        writeFileSync(join(sdir, file), `${msg}\n`);
        sh(sdir, "add", "-A");
        const date = `${tick++} +0000`;
        const p = Bun.spawnSync(["git", "-C", sdir, "commit", "-q", "-m", msg, ...(author ? ["--author", author] : [])], {
          env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null", GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
        });
        if (p.exitCode !== 0) throw new Error(String(p.stderr));
      };
      add("1", "Fix login redirect");
      add("2", "Bump deps by bob", "Bob Stone <bob@example.com>");
      add("3", "add a.b parser");
      add("4", "add axb parser");
      add("5", "refactor FIX for Stone's report", "Carol <carol@example.com>");
      add("6", "docs", "Bob Stone <bob@example.com>");
    });
    afterAll(() => rmSync(sdir, { recursive: true, force: true }));
    const subjects = async (query: string, skip = 0, limit = 30) => (await listLog(sdir, skip, limit, { query })).commits.map((c) => c.subject);

    test("finds commits by message, any case, newest first", async () => {
      expect(await subjects("fix")).toEqual(["refactor FIX for Stone's report", "Fix login redirect"]);
    });

    test("finds commits by author name or email, and merges them with message hits", async () => {
      expect(await subjects("bob")).toEqual(["docs", "Bump deps by bob"]);
      expect(await subjects("carol@example")).toEqual(["refactor FIX for Stone's report"]);
      // "stone": Bob's two commits by author, Carol's by message; each once, in order.
      expect(await subjects("stone")).toEqual(["docs", "refactor FIX for Stone's report", "Bump deps by bob"]);
    });

    test("the text is plain, not a pattern or an option", async () => {
      expect(await subjects("a.b")).toEqual(["add a.b parser"]);
      expect(await subjects("--all")).toEqual([]);
      expect(await subjects("[")).toEqual([]);
    });

    test("a search pages like the log and reports when nothing matches", async () => {
      const first = await listLog(sdir, 0, 2, { query: "stone" });
      expect(first.commits.map((c) => c.subject)).toEqual(["docs", "refactor FIX for Stone's report"]);
      expect(first.more).toBe(true);
      expect((await listLog(sdir, 2, 2, { query: "stone" })).more).toBe(false);
      expect(await subjects("stone", 2, 2)).toEqual(["Bump deps by bob"]);
      expect(await listLog(sdir, 0, 30, { query: "no such thing" })).toEqual({ commits: [], more: false });
    });
  });

  describe("filtering by file and date", () => {
    let fdir = "";
    let tz: string | undefined;
    const subjects = async (f: Parameters<typeof listLog>[3], skip = 0, limit = 30) => (await listLog(fdir, skip, limit, f)).commits.map((c) => c.subject);
    beforeAll(() => {
      // Dates are read in the server's zone: pin it so a commit at noon is on its own day everywhere.
      tz = process.env.TZ;
      process.env.TZ = "UTC";
      fdir = mkdtempSync(join(tmpdir(), "empi-gfilter-"));
      init(fdir);
      const add = (day: string, msg: string, files: Record<string, string>) => {
        for (const [name, text] of Object.entries(files)) {
          const full = join(fdir, name);
          Bun.spawnSync(["mkdir", "-p", join(full, "..")]);
          writeFileSync(full, text);
        }
        sh(fdir, "add", "-A");
        const date = `${day}T12:00:00+0000`;
        const p = Bun.spawnSync(["git", "-C", fdir, "commit", "-q", "-m", msg], {
          env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null", GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
        });
        if (p.exitCode !== 0) throw new Error(String(p.stderr));
      };
      add("2026-03-01", "start src", { "src/a.ts": "1\n", "README.md": "r\n" });
      add("2026-03-10", "docs page", { "docs/x.md": "x\n" });
      add("2026-03-10", "touch a again", { "src/a.ts": "2\n" });
      add("2026-03-20", "add b", { "src/b.ts": "b\n", "*": "glob\n" });
      add("2026-04-02", "fix b", { "src/b.ts": "b2\n" });
    });
    afterAll(() => {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
      rmSync(fdir, { recursive: true, force: true });
    });

    test("a file shows only the commits that touched it, a folder those that touched anything in it", async () => {
      expect(await subjects({ path: "src/a.ts" })).toEqual(["touch a again", "start src"]);
      expect(await subjects({ path: "src" })).toEqual(["fix b", "add b", "touch a again", "start src"]);
      expect(await subjects({ path: "nothing/here" })).toEqual([]);
    });

    test("a path is read literally: a glob character is a file name, not a pattern", async () => {
      expect(await subjects({ path: "*" })).toEqual(["add b"]);
      expect(await subjects({ path: "src/*.ts" })).toEqual([]);
    });

    test("a date range includes both end days, and either end may be left open", async () => {
      expect(await subjects({ since: "2026-03-10", until: "2026-03-10" })).toEqual(["touch a again", "docs page"]);
      expect(await subjects({ since: "2026-03-11" })).toEqual(["fix b", "add b"]);
      expect(await subjects({ until: "2026-03-09" })).toEqual(["start src"]);
      expect(await subjects({ since: "2027-01-01" })).toEqual([]);
    });

    test("file, dates and text narrow together, and paging works on the result", async () => {
      expect(await subjects({ path: "src", since: "2026-03-10", until: "2026-03-31" })).toEqual(["add b", "touch a again"]);
      expect(await subjects({ path: "src", query: "b" })).toEqual(["fix b", "add b"]);
      expect(await subjects({ path: "src", query: "b", since: "2026-04-01" })).toEqual(["fix b"]);
      const first = await listLog(fdir, 0, 1, { path: "src" });
      expect(first.commits.map((c) => c.subject)).toEqual(["fix b"]);
      expect(first.more).toBe(true);
      expect(await subjects({ path: "src" }, 3, 1)).toEqual(["start src"]);
    });

    test("a path that leaves the repository finds nothing instead of reading elsewhere", async () => {
      expect(await subjects({ path: "../../etc/passwd" })).toEqual([]);
    });

    test("parses the query string and says what is wrong with it", () => {
      const p = (s: string) => parseLogFilter(new URLSearchParams(s));
      expect(p("")).toEqual({});
      expect(p("q=%20fix&path=.%2Fsrc%2Fa.ts&since=2026-03-01&until=2026-03-31")).toEqual({ query: "fix", path: "src/a.ts", since: "2026-03-01", until: "2026-03-31" });
      expect(p("q=&path=%20&since=&until=")).toEqual({});
      expect(p("since=2026-02-31")).toBe("From must be a date like 2026-12-31.");
      expect(p("until=yesterday")).toBe("To must be a date like 2026-12-31.");
      expect(p("since=2026-05-02&until=2026-05-01")).toBe("The first day is after the last day.");
      expect(p(`q=${"x".repeat(201)}`)).toMatch(/at most 200/);
      expect(p(`path=${"x".repeat(501)}`)).toMatch(/at most 500/);
      expect(p("path=a%0Ab")).toMatch(/one line/);
      expect(cleanQuery("  fix \n  login ")).toBe("fix login");
    });

    test("git is told to read the path literally, and only when there is one", () => {
      expect(filterArgs({})).toEqual({ global: [], options: [], pathspec: [] });
      expect(filterArgs({ path: "-x", since: "2026-03-01" })).toEqual({ global: ["--literal-pathspecs"], options: ["--since=2026-03-01 00:00:00"], pathspec: ["--", "-x"] });
    });
  });

  describe("the phone's filter", () => {
    test("builds the route's query from the set fields only, trimmed and encoded", () => {
      expect(logQuery(NO_FILTER, 0, 30)).toBe("skip=0&limit=30");
      expect(logQuery({ query: " fix & go ", path: "src/a b.ts", since: "2026-03-01", until: "" }, 30, 30)).toBe("skip=30&limit=30&q=fix+%26+go&path=src%2Fa+b.ts&since=2026-03-01");
    });

    test("counts the filters set, ignoring blanks", () => {
      expect(activeFilters(NO_FILTER)).toBe(0);
      expect(activeFilters({ query: "  ", path: "src", since: "2026-03-01", until: "" })).toBe(2);
    });

    test("an empty result names what was asked for", () => {
      expect(noMatch(NO_FILTER)).toBe("No commits yet.");
      expect(noMatch({ query: "fix", path: "src", since: "2026-03-01", until: "" })).toBe("No commits match “fix”, in src, 2026-03-01 to today.");
      expect(noMatch({ ...NO_FILTER, until: "2026-03-31" })).toBe("No commits match the start to 2026-03-31.");
    });
  });
});
