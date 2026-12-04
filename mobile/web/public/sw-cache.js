// What the service worker keeps for offline use. Plain functions with no browser APIs so the tests can load them.
(function (root) {
  const MAX_ENTRIES = 120;
  const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
  const SKIP_PARAMS = ["q", "export", "time", "span"];

  /** "static": the app files; "data": history and task lists a phone should still show offline; null: live or sensitive, never kept. */
  function classify(pathname, search) {
    if (pathname.startsWith("/assets/") || pathname.startsWith("/fonts/") || pathname === "/icon.svg" || pathname === "/manifest.json") return "static";
    const params = new URLSearchParams(search);
    if (pathname === "/api/pins" || pathname === "/api/sessions" || pathname === "/api/em/tasks" || pathname === "/api/em/tasks/detail") return "data";
    if (/^\/api\/sessions\/[^/]+$/.test(pathname) && !SKIP_PARAMS.some((p) => params.has(p))) return "data";
    return null;
  }

  /** Paths of the app's own files named in an HTML or CSS text. */
  function refs(text) {
    return [...new Set([...text.matchAll(/["'(](\/(?:assets|fonts)\/[A-Za-z0-9._-]+)/g)].map((m) => m[1]))];
  }

  /** Which saved entries to drop: older than two weeks, then the oldest beyond the cap. `entries` is [{key, at}]. */
  function toDrop(entries, now, max = MAX_ENTRIES, maxAge = MAX_AGE_MS) {
    const fresh = entries.filter((e) => now - e.at <= maxAge).sort((a, b) => b.at - a.at);
    const keep = new Set(fresh.slice(0, max).map((e) => e.key));
    return entries.filter((e) => !keep.has(e.key)).map((e) => e.key);
  }

  /** Cached bundle files the current page no longer names (an older build left them). */
  function stale(cachedPaths, wanted) {
    const want = new Set(wanted);
    return cachedPaths.filter((p) => p.startsWith("/assets/") && !want.has(p));
  }

  const api = { classify, refs, toDrop, stale };
  if (typeof module !== "undefined") module.exports = api;
  else root.emPiCache = api;
})(typeof self !== "undefined" ? self : globalThis);
