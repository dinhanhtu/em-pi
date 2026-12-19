import { codeToCopy } from "../codeCopy.ts";
import { CodeRun } from "./CodeRun.tsx";
import { CopyButton } from "./CopyButton.tsx";

/** A fenced block with Copy and Run under it, so a command in a reply reaches the clipboard, or a shell, without selecting text on a phone. */
export function CodeBlock({ code, done }: { code: string; done: boolean }) {
  // while the fence is still streaming the text changes under the finger, so Copy waits for the closing ```
  const text = done ? codeToCopy(code) : null;
  return (
    <>
      <pre className="code">{code}</pre>
      {text !== null && <div className="code-foot"><CodeRun code={text} /><CopyButton text={() => text} label="Copy code" onError={(m) => window.alert(m)} /></div>}
    </>
  );
}
