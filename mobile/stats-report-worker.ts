// The worker thread behind stats-summary.ts: builds one source's usage report so the query and
// parse time lands off the server's event loop, and replies with the finished report. One
// instance per process.

import { reportNow, type ReportJob, type ReportReply } from "./stats-report-scan.ts";

// Bun workers take `message` events on the global scope and answer with the global postMessage.
addEventListener("message", async (e: MessageEvent<ReportJob>) => {
  const job = e.data;
  for (const [k, v] of Object.entries(job.env ?? {})) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  const reply: ReportReply = { key: job.key };
  try {
    reply.report = await reportNow(job.source, job.range);
  } catch {
    reply.failed = true; // a database mid-rewrite: the caller keeps the last report it got
  }
  postMessage(reply);
});
