// The worker thread behind session-totals.ts: scans omp's stats database so the query time lands
// off the server's event loop, and replies with the finished totals. One instance per process.

import { readTotals } from "./session-totals-scan.ts";

// Bun workers take `message` events on the global scope and answer with the global postMessage.
addEventListener("message", (e: MessageEvent<{ file: string }>) => {
  postMessage({ file: e.data.file, totals: [...readTotals(e.data.file)] });
});
