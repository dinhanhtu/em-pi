// em-pi routes from the header comments above each handler ("// POST /api/panes/<id>/answer {answer}: answers ..."), plus a
// scan of the code for routes that have no such header. The headers are the descriptions the model learns from, so a route
// without one is reported and left out rather than guessed at.

import { dangerOf, tidy, type Arg, type Entry, type Method } from "./entry.ts";

const HEADER = /^\s*\/\/ (?:GET|POST|PUT|DELETE)\s+\/api\//;
const SEGMENT = /^(GET|POST|PUT|DELETE)\s+(\/api\/\S*)\s*(.*)$/s;
const SPLIT = /;\s+(?=(?:GET|POST|PUT|DELETE)\s+\/api\/)/;

const stripComments = (text: string): string => text.split("\n").filter((l) => !/^\s*\/\//.test(l)).join("\n");

/** Index of the brace that closes the one at s[0], or -1. */
function closing(s: string): number {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

/** The names of the top-level keys in `a, b?: x, c: {d, e}`. */
function keys(inner: string): Arg[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of inner) {
    if (quote) quote = ch === quote ? "" : quote;
    else if (ch === '"' || ch === "'") quote = ch;
    else if ("{[(".includes(ch)) depth++;
    else if ("}])".includes(ch)) depth--;
    if (ch === "," && depth === 0 && !quote) {
      parts.push(cur);
      cur = "";
    } else cur += ch;
  }
  parts.push(cur);
  return parts.flatMap((p) => {
    const m = /^\s*([A-Za-z_]\w*)(\?)?/.exec(p);
    return m ? [{ name: m[1]!, optional: m[2] === "?" }] : [];
  });
}

// A header whose text is only a parenthesis or a two-word fragment ("unpins it") says nothing the model could route on.
const usable = (desc: string): boolean => desc.split(/\s+/).length >= 3 && /^[A-Za-z]/.test(desc);

function parseSegment(seg: string, source: string): Entry[] {
  const m = SEGMENT.exec(seg.trim());
  if (!m) return [];
  const method = m[1] as Method;
  const [rawPath = "", query = ""] = m[2]!.replace(/[:,.;]+$/, "").replace(/<(\w+)>/g, ":$1").split("?");
  const args: Arg[] = query.split("&").flatMap((q) => (q.split("=")[0] ? [{ name: q.split("=")[0]!, optional: true }] : []));
  let rest = m[3]!.trim();
  const body = (): void => {
    if (!rest.startsWith("{")) return;
    const end = closing(rest);
    if (end < 0) return;
    args.push(...keys(rest.slice(1, end)).filter((a) => !args.some((b) => b.name === a.name)));
    rest = rest.slice(end + 1).trim();
  };
  body();
  while (rest.startsWith("or {")) {
    rest = rest.slice(3);
    body();
  }
  if (rest.startsWith("->")) {
    rest = rest.slice(2).trim();
    const end = rest.startsWith("{") ? closing(rest) : -1;
    rest = end >= 0 ? rest.slice(end + 1).trim() : rest.replace(/^\S+\s*/, "");
  }
  const desc = tidy(rest.replace(/^:\s*/, ""));
  if (!usable(desc)) return [];
  // ":name/run|retry|stop" is one header for several routes that differ in their last segment.
  const alt = /([\w-]+(?:\|[\w-]+)+)$/.exec(rawPath);
  const paths = alt ? alt[1]!.split("|").map((a) => rawPath.replace(alt[1]!, a)) : [rawPath];
  return paths.map((p) => ({ id: `${method} ${p}`, kind: "api", desc, args, danger: dangerOf("api", method, p), source }));
}

/** Every documented route in one file's text. A header may run on over the next comment lines and may hold several routes joined by ";". */
export function documentedRoutes(text: string, file: string): Entry[] {
  const lines = text.split("\n");
  const out: Entry[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!HEADER.test(lines[i]!)) continue;
    let joined = lines[i]!.replace(/^\s*\/\/ /, "");
    let j = i + 1;
    while (j < lines.length && /^\s*\/\/ ?\S/.test(lines[j]!) && !HEADER.test(lines[j]!)) joined += ` ${lines[j]!.replace(/^\s*\/\/ ?/, "")}`, j++;
    for (const seg of joined.split(SPLIT)) {
      out.push(...parseSegment(seg, `${file}:${i + 1}`));
    }
    i = j - 1;
  }
  return out;
}

/** Route paths the code answers: string literals and `/^\/api\/x\/([^/]+)$/` patterns, dynamic segments as ":p". */
export function codeRoutes(text: string): string[] {
  const code = stripComments(text);
  const found = new Set<string>();
  for (const m of code.matchAll(/"(\/api\/[A-Za-z0-9/_:.-]*[A-Za-z0-9_])"/g)) found.add(m[1]!);
  for (const m of code.matchAll(/\\\/api\\\/(?:[A-Za-z0-9_\-\\\/]|\((?:[^()\\]|\\.)*\)|\[[^\]]*\]\+?)*/g)) {
    const alts = m[0].replace(/\((?:[^()\\]|\\.)*\)/g, (g) => (/^\(\?:[\w|-]+\)$/.test(g) || /^\([\w|-]+\)$/.test(g) ? g : "\u0000"));
    found.add(alts.replace(/\\\//g, "/").replace(/\u0000/g, ":p").replace(/\[[^\]]*\]\+?/g, ":p"));
  }
  return [...found];
}

const asPattern = (path: string): RegExp => new RegExp(`^${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:\w+/g, "[^/]+")}$`);

/** Code routes that no entry covers and no ignore rule excuses. An alternation "(a|b)" is checked once per name. */
export function undocumented(code: string[], entries: Entry[], ignored: string[] = []): string[] {
  const covered = [...entries.map((e) => e.id.split(" ")[1]!), ...ignored].map(asPattern);
  return code.flatMap((c) => {
    const alt = /\(([\w|-]+)\)/.exec(c);
    const paths = alt ? alt[1]!.split("|").map((a) => c.replace(alt[0], a)) : [c];
    return paths.filter((p) => !p.endsWith("/") && !covered.some((d) => d.test(p)));
  });
}

const sameSegments = (a: string, b: string): boolean => {
  const x = a.split("/");
  const y = b.split("/");
  return x.length === y.length && x.every((s, i) => s === y[i] || s.startsWith(":") || y[i]!.startsWith(":"));
};

/**
 * Documented routes the code no longer answers: a header that outlived its handler would teach the model a route that 404s.
 * Routes matched by a regex with optional groups cannot be read back from it, so a route also counts as live when its own
 * file still mentions its last path segment.
 */
export function stale(code: string[], entries: Entry[], fileText: (file: string) => string | null): Entry[] {
  const paths = code.flatMap((c) => {
    const alt = /\(([\w|-]+)\)/.exec(c);
    return alt ? alt[1]!.split("|").map((a) => c.replace(alt[0], a)) : [c];
  });
  return entries.filter((e) => {
    const path = e.id.split(" ")[1]!;
    if (paths.some((p) => sameSegments(p, path))) return false;
    const last = path.split("/").filter((s) => !s.startsWith(":")).pop()!;
    const text = fileText(e.source.split(":")[0]!);
    return !(text !== null && new RegExp(`\\b${last.replace(/\W/g, "\\$&")}\\b`).test(stripComments(text)));
  });
}
