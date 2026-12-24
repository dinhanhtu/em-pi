// Nothing leaves this machine for training until it has been through here. `scrub` replaces what it knows is private;
// `leaks` is the second, stricter look that fails the export when something that looks private is left, because a
// pattern list is never complete and a leaked key cannot be taken back.

export interface ScrubOptions {
  /** Project name -> neutral stand-in. Matched as whole words, any case, with or without "-" or "_" inside. */
  projects?: Record<string, string>;
  /** Names of people and companies to blank out. */
  names?: string[];
  /** Client words that may sit inside a longer word ("kfusiondev", "travisdinh"): the whole word is replaced. */
  terms?: string[];
}

const RULES: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "<key>"],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}\b/g, "<jwt>"],
  [/\b(Bearer|Basic)\s+[\w.~+/=-]{12,}/gi, "$1 <token>"],
  [/\b(?:sk|pk|ghp|gho|ghs|glpat|xox[baprs]|AKIA|ASIA|AIza)[\w-]{12,}\b/g, "<token>"],
  [/\b(?:api[_-]?key|secret|token|password|passwd|pwd)(\s*[=:]\s*)["']?[^\s"',;]{6,}/gi, "<secret>"],
  [/\b\w+@\d{3,}\b/g, "<secret>"], // "Test@1234", a password written as a word
  [/\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, "<email>"],
  [/\bhttps?:\/\/\S+/g, "<url>"],
  [/\b(?:[\w-]+\.)+(?:ts\.net|ninosh\.us|vinova\.sg|internal|local|lan)\b/gi, "<host>"],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "<ip>"],
  [/\b(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\b/gi, "<mac>"],
  [/\/home\/(?!user\b)[a-z_][\w-]*/g, "/home/user"],
  [/\+\d[\d\s().-]{8,}\d|\b0\d{2,3}[\s.-]\d{3}[\s.-]\d{3,4}\b/g, "<phone>"],
  [/\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{40,}={0,2}/g, "<blob>"],
];

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "koufu-v1", "koufu v1" and "Koufu_v1" are one project in speech and in folder names.
const loose = (name: string): RegExp => new RegExp(`(?<![A-Za-z0-9])${name.split(/[-_ ]+/).map(escape).join("[-_ ]?")}(?![A-Za-z0-9])`, "gi");

const inside = (term: string): RegExp => new RegExp(`\\S*${escape(term)}\\S*`, "gi");

export function scrub(text: string, o: ScrubOptions = {}): string {
  let out = text;
  for (const [re, to] of RULES) out = out.replace(re, to);
  for (const [name, alias] of Object.entries(o.projects ?? {})) out = out.replace(loose(name), alias);
  for (const n of o.names ?? []) out = out.replace(loose(n), "<name>");
  for (const t of o.terms ?? []) out = out.replace(inside(t), "<client>");
  return out;
}

// Talk about a credential is dropped whole: the value may sit anywhere near the word, in a form no pattern knows.
const CREDENTIAL_TALK = /(?<!<)\b(?:passwords?|passwd|passcode|credentials?|secrets?|api[-_ ]?keys?)\b/i;

/** What still looks private after `scrub`: a non-empty list means the text must not be exported. */
export function leaks(text: string, o: ScrubOptions = {}): string[] {
  const found: string[] = [];
  const talk = text.match(CREDENTIAL_TALK);
  if (talk) found.push(talk[0]);
  for (const [re] of RULES) for (const m of text.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))) found.push(m[0]);
  for (const name of [...Object.keys(o.projects ?? {}), ...(o.names ?? [])]) for (const m of text.matchAll(loose(name))) found.push(m[0]);
  for (const t of o.terms ?? []) for (const m of text.matchAll(inside(t))) found.push(m[0]);
  return found;
}
