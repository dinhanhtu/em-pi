/** The tokens the PC panel (pcnode) paints with. It names them the way the dashboard does, so handing it the dashboard's resolved values re-skins it whole. */
const TOKENS = [
  "bg", "surface", "surface-bar", "surface-overlay", "surface-hover", "input-bg", "border", "border-strong", "text", "muted",
  "accent", "accent-2", "accent-fg", "accent-text", "accent-grad", "glow", "glass-blur", "bar-blur", "glass-highlight", "shadow-card",
  "ok", "warn", "bad", "backdrop", "radius",
];

/**
 * Makes an embedded same-origin page wear the dashboard's palette and keeps it in step while the palette, light or dark mode or
 * the weather changes. Inline values on the frame's root outrank the panel's own `:root` rules, so the panel needs no change.
 * Returns the stop function.
 */
export function followTheme(frame: HTMLIFrameElement): () => void {
  const host = document.documentElement;
  const apply = () => {
    const inner = frame.contentDocument?.documentElement;
    if (!inner) return;
    const look = getComputedStyle(host);
    for (const name of TOKENS) {
      const value = look.getPropertyValue(`--${name}`).trim();
      if (value) inner.style.setProperty(`--${name}`, value);
    }
    inner.style.colorScheme = look.colorScheme; // light-dark() in the values above resolves against this
  };
  apply();
  const watch = new MutationObserver(apply);
  watch.observe(host, { attributes: true });
  // Following the phone's light or dark changes no attribute, only the values the tokens resolve to.
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", apply);
  return () => {
    watch.disconnect();
    scheme.removeEventListener("change", apply);
  };
}
