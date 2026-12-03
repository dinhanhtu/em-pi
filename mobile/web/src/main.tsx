import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { adoptDeepLink } from "./router.ts";
import { initTheme } from "./ui/ThemeButton.tsx";
import "./base.css";
import "./components.css";

initTheme();
adoptDeepLink();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
