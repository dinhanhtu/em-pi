// Every HTTP route that handleApi can answer must refuse a caller with no credentials once a token is set.
// The probe paths are read out of the route sources themselves, so a new route family is covered without
// editing this file; a route that is open on purpose has to be named in PUBLIC with its reason.

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DeviceStore, useDevices } from "../devices.ts";
import { SubscriptionStore } from "../push.ts";
import { handleApi, type ApiContext } from "../routes.ts";

const MOBILE = join(import.meta.dir, "..");
const tmp = mkdtempSync(join(tmpdir(), "em-pi-route-auth-"));
useDevices(new DeviceStore(join(tmp, "devices.json")));

/** Paths that answer without credentials on purpose. */
const PUBLIC: [prefix: string, reason: string][] = [
  ["/api/webhook/", "guarded by the routine's own secret in the URL, not the dashboard token"],
];

/** Route files whose paths cannot be read out of a literal; each needs its own test. */
const NOT_ENUMERABLE: Record<string, string> = {
  "pcnode-routes.ts": "mounted at /pcnode and only when EM_PCNODE_URL is set; tests/pcnode.test.ts holds its 401",
};

/** One concrete string per way a route regex can match (alternatives and optional groups both taken). */
export function expand(re: string): string[] {
  let i = 0;
  const cap = (xs: string[]) => [...new Set(xs)].slice(0, 12);
  function seq(): string[] {
    let outs = [""];
    while (i < re.length && re[i] !== ")" && re[i] !== "|") {
      const c = re[i]!;
      let piece: string[];
      if (c === "\\") {
        const n = re[i + 1]!;
        i += 2;
        piece = [n === "d" ? "1" : n === "w" ? "a" : n];
      } else if (c === "(") {
        i++;
        if (re.startsWith("?:", i)) i += 2;
        piece = [];
        for (;;) {
          piece.push(...seq());
          if (re[i] === "|") i++;
          else break;
        }
        i++; // the closing parenthesis
      } else if (c === "[") {
        const close = re.indexOf("]", i);
        piece = [re.slice(i, close + 1) === "[^/]" ? "%251" : "a"]; // a pane id that decodes to a valid one
        i = close + 1;
      } else if (c === "^" || c === "$") {
        i++;
        piece = [""];
      } else {
        piece = [c];
        i++;
      }
      const q = re[i];
      if (q === "?" || q === "*") {
        i++;
        piece = ["", ...piece];
      } else if (q === "+") i++;
      else if (q === "{") {
        const close = re.indexOf("}", i);
        const min = Number(re.slice(i + 1, close).split(",")[0]);
        i = close + 1;
        piece = piece.map((p) => p.repeat(min));
      }
      outs = cap(outs.flatMap((o) => piece.map((p) => o + p)));
    }
    return outs;
  }
  return seq();
}

/** The /api paths a source file routes: literal paths and the regex literals that anchor on /api/. */
export function probePaths(source: string): string[] {
  const out = new Set<string>();
  for (const m of source.matchAll(/\/\^(\\\/api\\\/.*?)\$\//g)) for (const p of expand(m[1]!)) out.add(p);
  for (const m of source.matchAll(/["'`](\/api\/[A-Za-z0-9/_-]*)/g)) out.add(m[1]!);
  return [...out];
}

const handlerFiles = (): string[] => {
  const chain = readFileSync(join(MOBILE, "route-chain.ts"), "utf8");
  const routes = readFileSync(join(MOBILE, "routes.ts"), "utf8");
  const files = [...chain.matchAll(/import \{ handle\w+[^}]*\} from "\.\/([\w-]+\.ts)"/g)].map((m) => m[1]!);
  files.push(...[...routes.matchAll(/import \{ handle\w+[^}]*\} from "\.\/([\w-]+\.ts)"/g)].map((m) => m[1]!));
  return [...new Set([...files, "routes.ts"])].filter((f) => f !== "route-chain.ts");
};

const ctx: ApiContext = {
  token: "t",
  store: new SubscriptionStore(join(tmp, "subs.json")),
  vapid: { publicKey: "k", privateKey: "p" } as never,
  send: (async () => ({ ok: true })) as never,
  notifier: {} as never,
  digest: {} as never,
};
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

async function probe(path: string, api: ApiContext = ctx, via: Record<string, string> = {}): Promise<{ method: string; status: number }[]> {
  const answers: { method: string; status: number }[] = [];
  for (const method of METHODS) {
    const init: RequestInit = method === "GET" ? { headers: via } : { method, headers: { "content-type": "application/json", ...via }, body: "{}" };
    const res = await handleApi(new Request(`http://localhost:4790${path}`, { method, ...init }), new URL(`http://localhost:4790${path}`), api);
    if (res) answers.push({ method, status: res.status });
  }
  return answers;
}

describe("route auth", () => {
  test("a route with no credentials is refused unless it is on the public list", async () => {
    const open: string[] = [];
    const answered = new Map<string, number>(); // route file -> probes that reached a handler
    for (const file of handlerFiles()) {
      const paths = probePaths(readFileSync(join(MOBILE, file), "utf8"));
      for (const path of paths) {
        for (const { method, status } of await probe(path)) {
          answered.set(file, (answered.get(file) ?? 0) + 1);
          const allowed = PUBLIC.some(([prefix]) => path.startsWith(prefix));
          if (!allowed && status !== 401 && status !== 403) open.push(`${method} ${path} -> ${status} (${file})`);
        }
      }
    }
    expect(open).toEqual([]);
    const silent = handlerFiles().filter((f) => f !== "routes.ts" && !(answered.get(f) ?? 0) && !(f in NOT_ENUMERABLE));
    expect(silent).toEqual([]); // a handler no probe reached is a handler this test cannot vouch for
  });

  // The tunnel connects from loopback, so with no token the peer address cannot be what makes a request trusted.
  test("with no token configured, a request that came through the tunnel or a proxy is refused on every route", async () => {
    const open: string[] = [];
    for (const via of [{ "cf-connecting-ip": "203.0.113.9" }, { "x-forwarded-for": "203.0.113.9" }] as Record<string, string>[]) {
      for (const file of handlerFiles()) {
        for (const path of probePaths(readFileSync(join(MOBILE, file), "utf8"))) {
          for (const { method, status } of await probe(path, { ...ctx, token: null }, via)) {
            const allowed = PUBLIC.some(([prefix]) => path.startsWith(prefix));
            if (!allowed && status !== 401 && status !== 403) open.push(`${method} ${path} ${Object.keys(via)[0]} -> ${status} (${file})`);
          }
        }
      }
    }
    expect(open).toEqual([]);
  });

  test("the probe reader finds routes and expands optional and alternative groups", () => {
    expect(expand("\\/api\\/panes\\/([^/]+)\\/ghost")).toEqual(["/api/panes/%251/ghost"]);
    expect(new Set(expand("\\/api\\/x(?:\\/(a|b))?"))).toEqual(new Set(["/api/x", "/api/x/a", "/api/x/b"]));
    expect(expand("\\/api\\/q\\/([0-9a-f]{8})")).toEqual(["/api/q/aaaaaaaa"]);
    expect(probePaths('const m = path.match(/^\\/api\\/panes\\/([^/]+)\\/ghost$/);')).toEqual(["/api/panes/%251/ghost"]);
  });
});
