import { splitUrls } from "../markdown.ts";

/** Plain text in which a typed http(s) address is a link; no other markup is read. */
export function Linkified({ text }: { text: string }) {
  return <>{splitUrls(text).map((p, i) => (p.url ? <a key={i} href={p.url} target="_blank" rel="noopener noreferrer">{p.text}</a> : p.text))}</>;
}
