#!/usr/bin/env bun
// em-pi mobile dashboard — tmux inventory, agent pane control, em tasks,
// finish notifications and the omp /collab launcher.
//
// Usage:
//   bun run mobile/server.ts [--port 4790] [--host 127.0.0.1]
//
// Security: write routes (send keys, subscribe, notify) refuse to run without
// an access token. Set MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token
// before exposing this beyond localhost. See mobile/README.md.

import { basename } from "node:path";
import { handleShare } from "./console-share.ts";
import { bindRefusal, isAuthed, loadToken } from "./auth.ts";
import { Digest } from "./digest-service.ts";
import { autoRunner } from "./monitor-auto.ts";
import { planService } from "./monitor-plan.ts";
import { QuotaWatch } from "./quota-watch.ts";
import { StallWatch } from "./stall-watch.ts";
import { AgyAutocompactWatch } from "./agy-autocompact.ts";
import { GateWatch } from "./gate-watch.ts";
import { RoutineWatch } from "./routine-watch.ts";
import { autopilot, autopilotLog } from "./autopilot.ts";
import { setAnswersIn } from "./autopilot-pane.ts";
import { AutopilotWatch } from "./autopilot-watch.ts";
import { paneApprovals } from "./autopilot-approvals.ts";
import { paneAsks } from "./autopilot-panes.ts";
import { paneSuggestions } from "./autopilot-suggest.ts";
import { EventHub, handleEvents } from "./events.ts";
import { triggerCollab, type CollabMode } from "./collab.ts";
import { IdleTracker, Notifier, WaitTracker } from "./notify.ts";
import { narrated } from "./steward-notify.ts";
import { loadVapid, makeSender, sendToAll, SubscriptionStore, type PushPayload } from "./push.ts";
import { handleApi, type ApiContext } from "./routes.ts";
import { paneSnapshot } from "./snapshot.ts";
import { handleTerminal, terminalSocket, type WsData } from "./terminal-routes.ts";
import { takeWatch } from "./pane-watches.ts";
import { CommandWatch } from "./command-watch.ts";
import { OsNoticeListener } from "./os-notice-listener.ts";
import { finishNote, onRunFinish } from "./console-runs.ts";
import { queue } from "./queued.ts";
import { startQueueRunner } from "./queue-start.ts";
import { startAgentMemory } from "./agent-restore.ts";
import { noteRequest, startLoopLag } from "./loop-lag.ts";
import { alertLog, recorded } from "./alert-log.ts";
import { snoozable, snooze } from "./snooze.ts";
import { rexEventsLive, startRexEvents } from "./rex-events.ts";
import { startWatcher } from "./watch.ts";
import { handlePairing } from "./pair-routes.ts";
import { rememberPort } from "./tailnet-url.ts";
import { handleFileLink } from "./file-link.ts";
import { handleLogin, throttleGuesses } from "./login-routes.ts";
import { loginPage, serveStatic } from "./web.ts";

function parseArgs(argv: string[]): { port: number; host: string } {
  let port = 4790;
  let host = "127.0.0.1";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) port = Number(argv[++i]);
    else if (arg === "--host" && argv[i + 1]) host = argv[++i]!;
  }
  return { port, host };
}

const { port, host } = parseArgs(Bun.argv.slice(2));
rememberPort(port);
const TOKEN = loadToken();
const refusal = bindRefusal(host, TOKEN);
if (refusal) {
  console.error(refusal);
  process.exit(1);
}

const vapid = loadVapid();
const store = new SubscriptionStore();
const send = makeSender(vapid, process.env.EM_PI_VAPID_SUBJECT ?? "https://em-pi.ninosh.us");
const tracker = new IdleTracker(
  Number(process.env.MOBILE_ACTIVE_MS ?? 10_000),
  Number(process.env.MOBILE_IDLE_MS ?? 20_000),
);
const waits = new WaitTracker(Number(process.env.MOBILE_WAIT_MS ?? 6_000));
const hub = new EventHub();
const sendAll = async (payload: PushPayload): Promise<number> => {
  const { sent } = await sendToAll(store, send, payload);
  const apps = hub.publish(payload);
  console.log(`push ${payload.tag} "${payload.title}" -> ${sent} device(s), ${apps} app stream(s)`);
  return sent + apps;
};
const deliver = recorded(snoozable(sendAll, snooze()), alertLog(), () => snooze().until() !== null);
const narrate = narrated(deliver); // finish and question pushes, in the steward's words when that is on
const notifier = new Notifier(narrate, (paneId) => tracker.cover(paneId), Date.now, undefined, takeWatch);
const digest = new Digest(deliver);
digest.start();
planService(deliver).start(); // the end-of-day plan for tomorrow
autoRunner(deliver).watch(); // Auto mode: runs a started plan stage by stage
new QuotaWatch(deliver).start();
new StallWatch(deliver, () => store.list().some((s) => s.prefs?.stalled === true)).start();
new AgyAutocompactWatch().start();
startQueueRunner(queue(), deliver);
new GateWatch(deliver).start();
new CommandWatch(deliver).start();
new OsNoticeListener().start(); // the desktop's own notifications, for the Inbox
// A long command run from the phone's Console announces itself when it ends, the same way a watched pane does.
onRunFinish((r) => {
  void deliver({ title: `Console finished · ${basename(r.cwd)}`, body: finishNote(r), paneId: r.paneId, tag: `console-${r.id}`, kind: "finish" });
});
new RoutineWatch(deliver).start();
const asks = paneAsks(TOKEN);
const approvals = paneApprovals();
const suggestions = paneSuggestions();
const autopilotWatch = new AutopilotWatch(autopilot(), autopilotLog(), undefined, undefined, async (w) => (await asks(w), await approvals(w), await suggestions(w)), deliver);
setAnswersIn((paneId) => autopilotWatch.answersIn(paneId));
autopilotWatch.start();
const api: ApiContext = { token: TOKEN, store, vapid, send, notifier, digest };
const watcher = startWatcher(tracker, waits, notifier, () => store.list().length > 0 || hub.size > 0, () => (rexEventsLive() ? 30_000 : 3_000));
startRexEvents((s) => {
  if (s.kind !== "layout") watcher.kick(); // a pane's agent finished, asked, rang or exited
});
// After a reboot the agents that were open come back (--continue); otherwise this only keeps the list current.
void startAgentMemory();
startLoopLag();

Bun.serve<WsData>({
  port,
  hostname: host,
  websocket: terminalSocket,
  async fetch(req, srv) {
    noteRequest(req);
    const url = new URL(req.url);

    const peer = srv.requestIP(req)?.address;
    const throttled = throttleGuesses(req, TOKEN, peer);
    if (throttled) return throttled;

    const login = await handleLogin(req, url, TOKEN, peer);
    if (login) return login;

    // The one route that needs no sign-in: a link someone made for one run's output.
    const shared = handleShare(req, url);
    if (shared) return shared;

    const fileLink = handleFileLink(req, url, TOKEN);
    if (fileLink) return fileLink;

    const pairing = await handlePairing(req, url, TOKEN);
    if (pairing) return pairing;

    if (url.pathname === "/" && !isAuthed(req, TOKEN)) return loginPage();

    if (url.pathname === "/api/panes") {
      if (!isAuthed(req, TOKEN)) return Response.json({ error: "unauthorized" }, { status: 401 });
      return Response.json(await paneSnapshot());
    }

    const collabMatch = url.pathname.match(/^\/api\/panes\/([^/]+)\/(collab|collab-stop)$/);
    if (collabMatch && req.method === "POST") {
      if (!isAuthed(req, TOKEN)) return Response.json({ error: "unauthorized" }, { status: 401 });
      return Response.json(await triggerCollab(decodeURIComponent(collabMatch[1]!), collabMatch[2] as CollabMode));
    }

    const events = handleEvents(req, url, srv, TOKEN, hub);
    if (events) return events;

    const term = await handleTerminal(req, url, srv, TOKEN);
    if (term === "upgraded") return undefined;
    if (term) return term;

    const handled = await handleApi(req, url, api);
    if (handled) return handled;

    // An unhandled /api/ path is a missing endpoint, not a page: an outdated client polling one
    // gets a JSON 404 it can report instead of the app shell it would try to parse as data.
    if (url.pathname.startsWith("/api/")) return Response.json({ error: "not found" }, { status: 404 });

    return serveStatic(url.pathname);
  },
});

console.log(`em-pi mobile dashboard listening on http://${host}:${port}`);
if (!TOKEN) {
  console.warn(
    "No access token set (MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token): " +
      "read-only routes are open to direct requests from this machine only (anything through a tunnel or proxy is refused) and every write route (send keys, push, notify) is disabled.",
  );
}
