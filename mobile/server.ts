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
import { isAuthed, loadToken } from "./auth.ts";
import { Digest } from "./digest-service.ts";
import { QuotaWatch } from "./quota-watch.ts";
import { StallWatch } from "./stall-watch.ts";
import { GateWatch } from "./gate-watch.ts";
import { RoutineWatch } from "./routine-watch.ts";
import { autopilot, autopilotLog } from "./autopilot.ts";
import { AutopilotWatch } from "./autopilot-watch.ts";
import { paneAsks } from "./autopilot-panes.ts";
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
import { finishNote, onRunFinish } from "./console-runs.ts";
import { queue } from "./queued.ts";
import { startQueueRunner } from "./queue-start.ts";
import { startAgentMemory } from "./agent-restore.ts";
import { alertLog, recorded } from "./alert-log.ts";
import { snoozable, snooze } from "./snooze.ts";
import { startWatcher } from "./watch.ts";
import { handlePairing } from "./pair-routes.ts";
import { loginPage, serveStatic } from "./web.ts";
import { handlePiSocket, warmPi } from "./pi-routes.ts";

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
const TOKEN = loadToken();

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
new QuotaWatch(deliver).start();
new StallWatch(deliver, () => store.list().some((s) => s.prefs?.stalled === true)).start();
startQueueRunner(queue(), deliver);
new GateWatch(deliver).start();
new CommandWatch(deliver).start();
// A long command run from the phone's Console announces itself when it ends, the same way a watched pane does.
onRunFinish((r) => {
  void deliver({ title: `Console finished · ${basename(r.cwd)}`, body: finishNote(r), paneId: r.paneId, tag: `console-${r.id}`, kind: "finish" });
});
new RoutineWatch(deliver).start();
new AutopilotWatch(autopilot(), autopilotLog(), undefined, undefined, paneAsks(TOKEN), deliver).start();
const api: ApiContext = { token: TOKEN, store, vapid, send, notifier, digest };
startWatcher(tracker, waits, notifier, () => store.list().length > 0 || hub.size > 0);
// After a reboot the agents that were open come back (--continue); otherwise this only keeps the list current.
void startAgentMemory();

// The Pi's client bundle is minutes away over a slow link: have it on disk before a phone asks, and look again
// for a new one after a deploy.
void warmPi();
setInterval(() => void warmPi(), 10 * 60_000).unref();

Bun.serve<WsData>({
  port,
  // A bundle that is still on its way from the Pi holds its request open well past Bun's 10 s default.
  idleTimeout: 120,
  hostname: host,
  websocket: terminalSocket,
  async fetch(req, srv) {
    const url = new URL(req.url);

    const pairing = await handlePairing(req, url, TOKEN);
    if (pairing) return pairing;

    if (url.pathname === "/login") {
      const token = url.searchParams.get("token") ?? "";
      if (TOKEN && token === TOKEN) {
        return new Response(null, {
          status: 302,
          headers: {
            location: "/",
            "set-cookie": `dash_token=${TOKEN}; Path=/; HttpOnly; SameSite=Lax`,
          },
        });
      }
      return loginPage(TOKEN ? "Wrong token." : undefined);
    }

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

    const piSocket = handlePiSocket(req, url, srv, TOKEN);
    if (piSocket === "upgraded") return undefined;
    if (piSocket) return piSocket;

    const handled = await handleApi(req, url, api);
    if (handled) return handled;

    return serveStatic(url.pathname);
  },
});

console.log(`em-pi mobile dashboard listening on http://${host}:${port}`);
if (!TOKEN) {
  console.warn(
    "No access token set (MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token): " +
      "read-only routes are open and every write route (send keys, push, notify) is disabled.",
  );
}
