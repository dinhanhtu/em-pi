import { useEffect, useState } from "react";
import { heldSince, seenAt } from "./alertsSeen.ts";
import { usePoll, useScrollPlace, type Polled } from "./hooks.ts";
import { useBarInsets } from "./useBarInsets.ts";
import { panesPollMs } from "./logic.ts";
import { inboxCount, inboxLabel, tabTitle } from "./routineLogic.ts";
import { rememberTab } from "./tabMemory.ts";
import { setTab } from "./look.ts";
import { useRoute, go, paneHash } from "./router.ts";
import type { AlertItem, GateItem, Pane, Route, RoutineRun } from "./types.ts";
import { BottomNav } from "./ui/BottomNav.tsx";
import { OfflineNote } from "./ui/OfflineNote.tsx";
import { PushButton } from "./ui/PushButton.tsx";
import { GaugeIcon, MonitorIcon, MoonIcon, PhoneIcon, PinIcon } from "./ui/icons.tsx";
import { SnoozeBar } from "./ui/SnoozeBar.tsx";
import { StewardBubble } from "./ui/StewardBubble.tsx";
import { AutopilotBanner } from "./ui/AutopilotBanner.tsx";
import { ThemeButton } from "./ui/ThemeButton.tsx";
import { PaneList } from "./views/PaneList.tsx";
import { PaneView } from "./views/PaneView.tsx";
import { AllPins } from "./views/AllPins.tsx";
import { Alerts } from "./views/Alerts.tsx";
import { Monitor } from "./views/Monitor.tsx";
import { Devices } from "./views/Devices.tsx";
import { ShareTarget } from "./views/ShareTarget.tsx";
import { Projects } from "./views/Projects.tsx";
import { PcNode } from "./views/PcNode.tsx";
import { Sessions } from "./views/Sessions.tsx";
import { Stats } from "./views/Stats.tsx";
import { Tasks } from "./views/Tasks.tsx";
import { GitView } from "./views/GitView.tsx";
import { ExplorerView } from "./views/ExplorerView.tsx";
import { ConsoleView } from "./views/ConsoleView.tsx";
import { GlobalConsole } from "./views/GlobalConsole.tsx";
import { TerminalView } from "./views/TerminalView.tsx";
import { Transcript } from "./views/Transcript.tsx";
import { Inbox } from "./views/Inbox.tsx";
import { useAlertSpeech } from "./ui/useAlertSpeech.ts";

const TITLES = { panes: "Panes", sessions: "Sessions", tasks: "Tasks", stats: "Stats" } as const;

const NO_PANES: Pane[] = [];

/** The steward bubble floats over every screen, so it sits beside them here instead of inside one of them. */
export function App() {
  const route = useRoute();
  const panes = usePoll<Pane[]>("/api/panes", panesPollMs(route.name));
  return (
    <>
      <Screens route={route} panes={panes} />
      <StewardBubble panes={panes.data ?? NO_PANES} route={route} />
    </>
  );
}

function Screens({ route, panes }: { route: Route; panes: Polled<Pane[]> }) {
  useAlertSpeech(); // reads needs-you alerts aloud on whichever view is open, when the steward's settings ask for it
  const app = useBarInsets(route.name);
  const place = useScrollPlace(route.name); // Panes, Sessions, Tasks and Stats each keep the place you left them at
  const [note, setNote] = useState<string | null>(null);
  const snooze = usePoll<{ until: number | null }>("/api/snooze", 120_000); // changed from this device, which reloads it
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const snoozed = (snooze.data?.until ?? 0) > Date.now();
  const alerts = usePoll<{ alerts: AlertItem[] }>("/api/alerts", 60_000);
  const held = heldSince(alerts.data?.alerts ?? [], seenAt());
  const waiting = (panes.data ?? []).filter((p) => p.agent && p.status === "attention").length;
  // Open gates: push arrives faster and the Inbox polls them every 5 s, so this is only the badge.
  const gates = usePoll<{ gates: GateItem[] }>(document.visibilityState !== "hidden" ? "/api/gates" : null, 30_000);
  const openGates = (gates.data?.gates ?? []).filter((g) => g.status === "open").length;
  // A failed, stuck or refused routine waits on you like a question does, and its push can be missed, so the badge counts it too.
  const routines = usePoll<{ runs: RoutineRun[]; bad?: unknown[] }>(document.visibilityState !== "hidden" ? "/api/routines" : null, 60_000);
  const refused = routines.data?.bad?.length ?? 0;
  const osNotices = usePoll<{ unread: number }>(document.visibilityState !== "hidden" ? "/api/os-notices" : null, 60_000);
  const unreadNotices = osNotices.data?.unread ?? 0;
  const inbox = inboxCount(openGates, routines.data?.runs ?? [], refused, Date.now(), unreadNotices);

  const needsYou = waiting + inbox;
  useEffect(() => {
    // The tab title and, where the browser has one, the app icon badge say how many agents and routines need you.
    document.title = tabTitle(needsYou);
    if (needsYou > 0) void navigator.setAppBadge?.(needsYou).catch(() => {});
    else void navigator.clearAppBadge?.().catch(() => {});
  }, [needsYou]);

  useEffect(() => {
    // A fresh opening of the app lands here, so the tab you last stood on is the one you get back.
    rememberTab(route.name);
    setTab(route.name);
  }, [route.name]);

  useEffect(() => {
    // A notification tap focuses an already-open window instead of loading a new one.
    const on = (e: MessageEvent) => {
      if (e.data?.type === "open-pane" && e.data.paneId) go(paneHash(e.data.paneId));
      else if (e.data?.type === "open-view" && e.data.view === "stats") go("#/stats");
      else if (e.data?.type === "open-view" && e.data.view === "inbox") go("#/inbox");
      else if (e.data?.type === "open-view" && e.data.view === "monitor") go("#/monitor");
    };
    navigator.serviceWorker?.addEventListener("message", on);
    return () => navigator.serviceWorker?.removeEventListener("message", on);
  }, []);

  if (route.name === "pane") return <PaneView key={route.id} id={route.id} panes={panes.data} />; // a fresh view per pane, so one pane's "closed" never carries to the next
  if (route.name === "terminal") return <TerminalView id={route.id} />;
  if (route.name === "git") return <GitView id={route.id} />;
  if (route.name === "explorer") return <ExplorerView key={route.id} id={route.id} />;
  if (route.name === "console") return <ConsoleView id={route.id} />;
  if (route.name === "globalConsole") return <GlobalConsole />;
  // A fresh view per session: the previous session's page cursor must not page back through the next one, which 404s once per page it chases.
  if (route.name === "session") return <Transcript key={route.id} id={route.id} jump={route.jump} />;
  if (route.name === "devices") return <Devices />;
  if (route.name === "pc") return <PcNode />;
  if (route.name === "projects") return <Projects />;
  if (route.name === "pins") return <AllPins />;
  if (route.name === "alerts") return <Alerts />;
  if (route.name === "inbox") return <Inbox />;
  if (route.name === "monitor") return <Monitor />;
  if (route.name === "share") return <ShareTarget panes={panes.data} error={panes.error} />;

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <h1>{TITLES[route.name]}</h1>
        <button className="icon-btn" aria-label="Pinned messages" title="Pinned messages" onClick={() => go("#/pins")}><PinIcon /></button>
        <button className="icon-btn" data-track="Inbox" aria-label={inboxLabel(openGates, routines.data?.runs ?? [], refused, Date.now(), unreadNotices)} title="Inbox: routine questions and routines" onClick={() => go("#/inbox")}><span aria-hidden="true">✦</span>{inbox > 0 && <span className="count" aria-hidden="true">{inbox}</span>}</button>
        <button className="icon-btn" data-track="Monitor" aria-label="Monitor: every pane, resources, issues and tomorrow's plan" title="Monitor" onClick={() => go("#/monitor")}><GaugeIcon /></button>
        <button className="icon-btn" data-track="This PC" aria-label="This PC: screen, volume, display" title="This PC" onClick={() => go("#/pc")}><MonitorIcon /></button>
        <button className="icon-btn" aria-label="Devices and pairing" title="Devices" onClick={() => go("#/devices")}><PhoneIcon /></button>
        <button className="icon-btn" aria-label={held ? `Snooze all alerts, ${held} held alert${held === 1 ? "" : "s"} not seen` : "Snooze all alerts"} title="Snooze all alerts" aria-pressed={snoozed} onClick={() => setSnoozeOpen(!snoozeOpen)}>
          <MoonIcon />
          {held > 0 && <span className="count" aria-hidden="true">{held}</span>}
        </button>
        <PushButton onMessage={setNote} />
        <ThemeButton />
      </header>
      <main className="content" ref={place}>
        <OfflineNote />
        <SnoozeBar until={snooze.data?.until ?? null} open={snoozeOpen} reload={snooze.reload} held={held} />
        <AutopilotBanner />
        {note && <div className="error" role="alert">{note}</div>}
        {route.name === "panes" && <PaneList panes={panes.data} error={panes.error} reload={panes.reload} />}
        {route.name === "sessions" && <Sessions />}
        {route.name === "tasks" && <Tasks />}
        {route.name === "stats" && <Stats />}
        <div className="steward-spacer" aria-hidden="true" />
      </main>
      <BottomNav route={route} attention={waiting} />
    </div>
  );
}
