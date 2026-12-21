import { splitUrls } from "../markdown.ts";
import { chatPane, splitPaths } from "../pathLogic.ts";
import { PathCode } from "./PathCode.tsx";

/** Plain text in which a typed http(s) address is a link and, in a pane's chat, a project path opens in its Explorer; no other markup is read. */
export function Linkified({ text }: { text: string }) {
  const pane = chatPane(location.hash);
  return (
    <>
      {splitUrls(text).map((u, i) => {
        if (u.url) return <a key={i} href={u.url} target="_blank" rel="noopener noreferrer">{u.text}</a>;
        return pane ? splitPaths(u.text).map((t, j) => (t.path ? <PathCode key={`${i}p${j}`} pane={pane} code={t.text} path={t.path} /> : t.text)) : u.text;
      })}
    </>
  );
}
