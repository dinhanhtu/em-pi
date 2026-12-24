// The worker thread behind routine-spend.ts: scans omp's stats database and the routine ledger so
// the query time lands off the server's event loop, and replies with the finished rows. One
// instance per process.

import { routineSpend, type SpendJob } from "./routine-spend-scan.ts";

// Bun workers take `message` events on the global scope and answer with the global postMessage.
addEventListener("message", (e: MessageEvent<SpendJob>) => {
  const { key, range, db, ledger, sessions } = e.data;
  postMessage({ key, spend: routineSpend(range, sessions ? new Map(sessions) : undefined, db, ledger) });
});
