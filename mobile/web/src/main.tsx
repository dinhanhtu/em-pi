import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { adoptDeepLink } from "./router.ts";
import { initTheme } from "./ui/ThemeButton.tsx";
import "./base.css";
import "./components.css";

initTheme();
// The worker also keeps the app and recent history for offline use, so every browser registers it, push or not.
navigator.serviceWorker?.register("/sw.js").catch(() => {});
adoptDeepLink();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
