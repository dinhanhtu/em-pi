// Block structure of the prose between code fences in an assistant message: headings, rules, quotes, lists, tables and
// paragraphs. Parsed to plain data (the renderer builds React nodes, never HTML, so agent output cannot inject markup).

export type Align = "left" | "right" | "center" | null;
export type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "rule" }
  | { kind: "quote"; text: string }
  | { kind: "list"; items: { depth: number; marker: string; text: string }[] }
  | { kind: "table"; head: string[]; align: Align[]; rows: string[][] }
  | { kind: "math"; text: string }
  | { kind: "para"; text: string };

/** The `:::name Title` blocks an agent may write; each has its own colour. Other names stay plain text. */
export const CALLOUTS = ["note", "tip", "important", "warning", "caution", "insight"] as const;
export type Callout = (typeof CALLOUTS)[number];
const CALLOUT = new RegExp(`^(:{3,})(${CALLOUTS.join("|")})(?:[ \\t]+(.*?))?[ \\t]*$`);

/** The callout a line opens, or null. `colons` is how many it was opened with; only a line with at least as many closes it. */
export function openCallout(line: string): { colons: number; name: Callout; title: string } | null {
  const m = CALLOUT.exec(line);
  if (!m) return null;
  const name = m[2] as Callout;
  return { colons: m[1]!.length, name, title: m[3]?.trim() || name[0]!.toUpperCase() + name.slice(1) };
}

/** The index of the line that closes the callout opened at `from`, or -1 while it is still open (streaming). A `:::` inside a code fence does not close it. */
export function calloutEnd(lines: readonly string[], from: number, colons: number): number {
  const close = new RegExp(`^:{${colons},}[ \\t]*$`);
  let fence = "";
  for (let j = from + 1; j < lines.length; j++) {
    const f = /^\s*(```|~~~)/.exec(lines[j]!)?.[1];
    if (fence) { if (f === fence) fence = ""; } else if (f) fence = f;
    else if (close.test(lines[j]!)) return j;
  }
  return -1;
}

export type Piece = { kind: "text"; text: string } | { kind: "callout"; name: Callout; title: string; body: string };

/**
 * The text cut into callouts and the text between them, before the code fences are looked at, so a callout can hold a fence.
 * A callout opener inside a fence is code, not an opener; an unclosed callout stays text until its closer arrives.
 */
export function splitCallouts(text: string): Piece[] {
  const lines = text.split("\n");
  const out: Piece[] = [];
  let from = 0;
  let fence = "";
  for (let i = 0; i < lines.length; i++) {
    const f = /^\s*(```|~~~)/.exec(lines[i]!)?.[1];
    if (fence) { if (f === fence) fence = ""; continue; }
    if (f) { fence = f; continue; }
    const call = openCallout(lines[i]!);
    const end = call ? calloutEnd(lines, i, call.colons) : -1;
    if (!call || end < 0) continue;
    if (i > from) out.push({ kind: "text", text: lines.slice(from, i).join("\n") });
    out.push({ kind: "callout", name: call.name, title: call.title, body: lines.slice(i + 1, end).join("\n") });
    from = end + 1;
    i = end;
  }
  if (from < lines.length || out.length === 0) out.push({ kind: "text", text: lines.slice(from).join("\n") });
  return out;
}

/**
 * Inline `$...$` math, as written for a Markdown preview (`$\\textcolor{red}{words}$`). A dollar sign next to a space or a digit
 * is money, and a span with no TeX in it ("$HOME/$PATH") is a shell variable, so neither is math.
 */
export const SINGLE_MATH = /\$(?![\s$])(?:[^$\n\\]|\\.)+?(?<!\s)\$(?![\d$])/;
export function singleMath(part: string): string | null {
  if (part.length < 3 || !part.startsWith("$") || part.startsWith("$$") || !part.endsWith("$")) return null;
  const tex = part.slice(1, -1);
  return /[\\^_{=]/.test(tex) ? tex : null;
}

export type Tint = { text: string; color?: string; bg?: string; border?: string };
const WRAP = /^\\(textcolor|colorbox|fcolorbox)\{([a-zA-Z]+|#[0-9a-fA-F]{3,8})\}(?:\{([a-zA-Z]+|#[0-9a-fA-F]{3,8})\})?\{(.*)\}$/s;

/**
 * Plain words wrapped only in `\textcolor`, `\colorbox` or `\fcolorbox`: shown as ordinary coloured text, because KaTeX would
 * set them in the italic math font with the spaces dropped. Anything with real TeX in it, or a colour that is not a bare
 * name or hex, is left to KaTeX (null).
 */
export function tintOf(tex: string): Tint | null {
  const out: Tint = { text: tex.trim() };
  for (let n = 0; n < 3; n++) {
    const m = WRAP.exec(out.text);
    if (!m) break;
    const [, cmd, a, b, body] = m;
    if (cmd === "fcolorbox" ? b === undefined : b !== undefined) return null;
    if (cmd === "textcolor") out.color ??= a;
    else if (cmd === "colorbox") out.bg ??= a;
    else (out.border ??= a), (out.bg ??= b);
    out.text = body!.trim();
  }
  return out.text && !/[\\^_{}=$]/.test(out.text) && (out.color || out.bg || out.border) ? out : null;
}

const HEADING = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const DIVIDER = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

/** The cells of a table row; a `\|` stays inside its cell, and the outer pipes are optional. */
export function cells(line: string): string[] {
  const parts = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/);
  return parts.map((c) => c.replaceAll("\\|", "|").trim());
}

const isDivider = (line: string): boolean => line.includes("-") && line.includes("|") && DIVIDER.test(line);

function alignOf(cell: string): Align {
  const l = cell.startsWith(":"), r = cell.endsWith(":");
  return l && r ? "center" : r ? "right" : l ? "left" : null;
}

export function parseBlocks(text: string): Block[] {
  const lines = text.split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "para", text: para.join("\n") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === "") { flush(); continue; }
    const h = HEADING.exec(line);
    if (h) { flush(); out.push({ kind: "heading", level: h[1]!.length, text: h[2]! }); continue; }
    if (RULE.test(line)) { flush(); out.push({ kind: "rule" }); continue; }
    const trim = line.trim();
    if (trim.startsWith("$$")) {
      const rest = trim.slice(2);
      if (trim.length > 4 && trim.endsWith("$$") && !trim.slice(2, -2).includes("$$")) {
        const inner = trim.slice(2, -2).trim();
        if (inner) { flush(); out.push({ kind: "math", text: inner }); continue; }
      } else if (!rest.includes("$$")) {
        const body: string[] = rest ? [rest] : [];
        let end = -1;
        for (let j = i + 1; j < lines.length; j++) {
          const cur = lines[j]!;
          const ctrim = cur.trim();
          if (ctrim.endsWith("$$") && !ctrim.slice(0, -2).includes("$$")) {
            const tail = ctrim.slice(0, -2).trim();
            if (tail) body.push(tail);
            end = j;
            break;
          }
          body.push(cur);
        }
        const tex = body.join("\n").trim();
        if (end >= 0 && tex) { flush(); out.push({ kind: "math", text: tex }); i = end; continue; }
      }
    }
    if (/^\s{0,3}>/.test(line)) {
      flush();
      const quoted: string[] = [];
      for (; i < lines.length && /^\s{0,3}>/.test(lines[i]!); i++) quoted.push(lines[i]!.replace(/^\s{0,3}>\s?/, ""));
      i--;
      out.push({ kind: "quote", text: quoted.join("\n") });
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && isDivider(lines[i + 1]!)) {
      flush();
      const head = cells(line);
      const align = cells(lines[i + 1]!).map(alignOf);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i]!.includes("|") && lines[i]!.trim() !== ""; i++) rows.push(cells(lines[i]!));
      i--;
      out.push({ kind: "table", head, align, rows });
      continue;
    }
    if (ITEM.test(line)) {
      flush();
      const items: { depth: number; marker: string; text: string }[] = [];
      for (; i < lines.length; i++) {
        const m = ITEM.exec(lines[i]!);
        if (m) items.push({ depth: Math.min(3, Math.floor(m[1]!.replaceAll("\t", "  ").length / 2)), marker: /\d/.test(m[2]!) ? m[2]! : "•", text: m[3]! });
        else if (/^\s+\S/.test(lines[i]!) && items.length && !HEADING.test(lines[i]!)) items[items.length - 1]!.text += `\n${lines[i]!.trim()}`; // a wrapped item
        else break;
      }
      i--;
      out.push({ kind: "list", items });
      continue;
    }
    para.push(line);
  }
  flush();
  return out;
}

/** The project file a relative link points at, or null when it is not one of `docs` (a URL, an anchor, a file git does not list as Markdown). */
export function resolveDocLink(from: string, href: string, docs: readonly string[]): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return null;
  let target = href.replace(/[?#].*$/, "");
  try { target = decodeURIComponent(target); } catch { return null; }
  if (!target) return null;
  const parts = target.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const seg of target.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") { if (!parts.pop()) return null; } else parts.push(seg);
  }
  const path = parts.join("/");
  return docs.includes(path) ? path : null;
}

export type Heading = { level: number; text: string; slug: string };

const plain = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*]/g, "").trim();

/** The headings of a document in order, each with its GitHub-style anchor (repeats get -1, -2); headings inside code fences do not count. */
export function outline(text: string): Heading[] {
  const seen = new Map<string, number>();
  const out: Heading[] = [];
  text.split("```").forEach((seg, i) => {
    if (i % 2 === 1) return;
    for (const b of parseBlocks(seg)) {
      if (b.kind !== "heading") continue;
      const shown = plain(b.text);
      const base = shown.toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, "").trim().replace(/\s/g, "-");
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      out.push({ level: b.level, text: shown, slug: n ? `${base}-${n}` : base });
    }
  });
  return out;
}

/** The `#anchor` of a link, lowercased and decoded, or "" when it has none. */
export function anchorOf(href: string): string {
  const i = href.indexOf("#");
  if (i < 0) return "";
  try { return decodeURIComponent(href.slice(i + 1)).toLowerCase(); } catch { return ""; }
}

export type UrlPart = { text: string; url?: string };

/** `text` cut into plain runs and bare http(s) addresses; trailing punctuation and an unmatched `)` stay outside the address. */
export function splitUrls(text: string): UrlPart[] {
  const out: UrlPart[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"'`]+/g)) {
    let url = m[0].replace(/[.,;:!?'\]]+$/, "");
    while (url.endsWith(")") && url.split(")").length > url.split("(").length) url = url.slice(0, -1).replace(/[.,;:!?'\]]+$/, "");
    if (!/^https?:\/\/[^/?#]+/.test(url)) continue;
    const i = m.index!;
    if (i > at) out.push({ text: text.slice(at, i) });
    out.push({ text: url, url });
    at = i + url.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** The `src` and alt text of a picture a reply writes as `<img src="..." alt="...">` or `![alt](src)`, or null for anything else. */
export function imageOf(part: string): { src: string; alt: string } | null {
  const md = /^!\[([^\]\n]*)\]\(([^)\s]+)\)$/.exec(part);
  if (md) return { src: md[2]!, alt: md[1]! };
  if (!/^<img\s[^>]*>$/i.test(part)) return null;
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(part);
  const src = attr("src");
  const alt = attr("alt");
  const from = src?.[1] ?? src?.[2];
  return from ? { src: from, alt: alt?.[1] ?? alt?.[2] ?? "" } : null;
}
