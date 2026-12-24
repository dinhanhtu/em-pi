import "./consoleLauncher.css";
import { globalConsoleHash, go, useRoute } from "../router.ts";
import { TerminalIcon } from "./icons.tsx";

/** A tab on the screen's right edge that opens the global Console from any screen; the middle of the edge is clear of headers, composers and the bottom bar. */
export function ConsoleLauncher() {
  const route = useRoute();
  if (route.name === "globalConsole") return null;
  return <button className="console-launcher" data-track="Open the global Console" aria-label="Console: run a command in any project" title="Console" onClick={() => go(globalConsoleHash)}><TerminalIcon /></button>;
}
