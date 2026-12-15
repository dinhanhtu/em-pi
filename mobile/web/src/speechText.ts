// What a message sounds like when read aloud: the words, not the markdown. Code, links and tables read badly letter by letter,
// so they are named or dropped. Kept apart from the button so the rewrite can be tested without a browser.

/** Longest piece handed to the phone's voice in one call (its engine refuses about 4000 characters). */
export const CHUNK_CHARS = 3000;

export function spokenText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?(```|$)/g, " Code block omitted. ")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "link")
    .replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, "") // a table's divider row
    .replace(/\|/g, ", ")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/(\*\*|__|\*|~~)/g, "")
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "")
    .replace(/\s*\n\s*/g, ". ")
    .replace(/([.!?:;,])(\s*\.)+/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** `text` in pieces of at most `max` characters, cut after a sentence end where there is one, so a long message is read in full. */
export function chunks(text: string, max = CHUNK_CHARS): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const window = rest.slice(0, max);
    const sentence = Math.max(window.lastIndexOf(". "), window.lastIndexOf("? "), window.lastIndexOf("! "));
    const cut = sentence > max / 2 ? sentence : window.lastIndexOf(" ");
    const at = cut > max / 2 ? cut + 1 : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

/** `text` as short pieces for the host's voice: the first sentence alone, so speech starts quickly, then runs of sentences. */
export function pieces(text: string): string[] {
  const head = /^[\s\S]{12,260}?[.!?](?:\s|$)/.exec(text);
  const first = head ? head[0].trim() : "";
  return [...(first ? [first] : []), ...chunks(text.slice(head ? head[0].length : 0).trim(), 240)].filter(Boolean);
}

/** The most new messages read in one go; after a longer silence (a locked phone) the newest few are enough. */
export const MAX_NEW = 3;

/**
 * The agent messages that arrived after `tail` (the id of the last message already seen), as words to read, oldest first, and
 * the new tail. When `tail` is gone from the list (the view was reloaded from further on) nothing is read: there is no telling
 * what was heard. Older messages loaded above the tail are not new either.
 */
export function newMessages(entries: { id: string; kind: string; text: string }[], tail: string | null): { texts: string[]; tail: string | null } {
  const last = entries[entries.length - 1]?.id ?? null;
  const at = tail === null ? -1 : entries.findIndex((e) => e.id === tail);
  if (at < 0) return { texts: [], tail: last };
  const texts = entries.slice(at + 1).filter((e) => e.kind === "assistant").map((e) => spokenText(e.text)).filter(Boolean);
  return { texts: texts.slice(-MAX_NEW), tail: last };
}
