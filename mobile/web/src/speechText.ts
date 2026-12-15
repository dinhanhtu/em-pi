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
