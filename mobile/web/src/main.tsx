import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { androidNotify } from "./android.ts";
import { adoptDeepLink } from "./router.ts";
import { startUsage } from "./usage.ts";
import { initTheme } from "./ui/ThemeButton.tsx";
import { NewBuild } from "./ui/NewBuild.tsx";
import { SendUndo } from "./ui/SendUndo.tsx";
import { QuotaBar } from "./ui/QuotaBar.tsx";
import { SystemStrip } from "./ui/SystemStrip.tsx";
import { ConsoleLauncher } from "./ui/ConsoleLauncher.tsx";
import "./base.css";
import "./palettes.css";
import "./components.css";
import "./codeblock.css";
import "./floatingBars.css";
import "./ui/paneColor.css";
import "./ui/sessionColor.css";
import "./ui/taskColor.css";
import "./ui/projectColor.css";
import "./ui/statsColor.css";
import "./ui/inboxColor.css";
import "./ui/consoleColor.css";
import "./ui/gitColor.css";

initTheme();
if (androidNotify()) document.documentElement.classList.add("in-app");
// The worker also keeps the app and recent history for offline use, so every browser registers it, push or not.
navigator.serviceWorker?.register("/sw.js").catch(() => {});
adoptDeepLink();
startUsage();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QuotaBar />
    <App />
    <SystemStrip compact />
    <ConsoleLauncher />
    <NewBuild />
    <SendUndo />
  </StrictMode>,
);
