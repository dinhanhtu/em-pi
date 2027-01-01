// The text client's state: what is loaded, which screen is open, and what each key does. It keeps no truth of its own: every action
// is a call to the dashboard, and the next poll shows the result.

import { filterPanes, paneTitle, projectOf, pushRecent } from "../web/src/logic.ts";
import { panesInProcess } from "./pane-backend.ts";
import { systemNotice } from "./system-low.ts";
import { editQueuedPrompt, queuedSchedule } from "../web/src/queueTime.ts";
import type { AgentTotal, Entry, GateItem, GitCommit, GitCommitDetail, GitRepo, KnownRoutine, OpenSession, OpenTarget, Pane, PaneAccount, Project, Queued, Quota, RoutineRun, SessionRow, Snippet, StatsRange, StatsReport } from "../web/src/types.ts";
import { Api } from "./api.ts";
import { answerOf, openForm, toggle, type Form } from "./gate-form.ts";
import { isApproveGate } from "../web/src/gateLogic.ts";
import { projectOf as routineProject } from "../web/src/routineLogic.ts";
import { gateDiffPath, gateFileAt, gateGitPath, type GateGit } from "./gate-git.ts";
import { okAll } from "./ack-all.ts";
import { flowLines } from "./flow.ts";
import { gitRows, type GitPick } from "./git.ts";
import { diffLines, diffPath, followLine, moveGitSel, type GitDiffBody } from "./git-diff.ts";
import { commitPath, commitRows, logKey, logPath, startLog, type CommitView, type GitLogState } from "./git-log.ts";
import { copyExplorerTarget } from "./explorer-copy.ts";
import { changedKey, readChanged, startChanged, type ChangedState } from "./explorer-changed.ts";
import { explorerFileLines, explorerRows, firstEntryRow, nextExplorerOrder, type ExplorerState } from "./explorer.ts";
import { FIND_MIN_CHARS, readFind, startFind, type FindState } from "./explorer-find.ts";
import { newestKey, readNewest } from "./explorer-newest.ts";
import { docLines, docPath, docsPath, startDocs, type DocsState } from "./git-docs.ts";
import { branchesKey, branchesPath, gitActionPath, startBranches, switchQuestion, type BranchesState } from "./git-branches.ts";
import { messageKey, moveAll, moveFile, stagedCount, type GitMove } from "./git-stage.ts";
import { finishSubject, subjectPath } from "./git-subject.ts";
import { syncFor, type GitSync } from "./git-sync.ts";
import type { GitBranch } from "../web/src/types/git.ts";
import type { ReplyMode } from "../web/src/replyMode.ts";
import { futureResets, laterKey, startLater, type Later } from "./later.ts";
import { compactAgent, compactAsk, compactPane, compactWaiting } from "./compact.ts";
import { changeModel, modelAgent, modelKey, modelWaiting, type ModelBox } from "./model.ts";
import { loadModels, loadPlanModels } from "./model-complete.ts";
import { bulkTargets, changeAll, type BulkBox } from "./bulk-model.ts";
import { DEFAULT_TONE, type Tone, type WordingIssue } from "../web/src/wordingTones.ts";
import { CHECK_KEY, CHECK_ROWS, checkHint, checkKey, checkRows, checkText, newPick, pickHint, pickKey, pickRows, rewordText, WORDING_KEY, type WordingPick } from "./wording.ts";
import { applyIssue, stillThere } from "../web/src/wordingLogic.ts";
import { launchOf, openAgentIn, openKey, openRefusal, type OpenBox } from "./open-agent.ts";
import { attachFile, attachKey, recentPictures, startAttach, withAttached, type AttachBox } from "./attach.ts";
import { canAsk, detectAccount, detectedNote, detectWaiting } from "./detect-account.ts";
import { pinAccount, pinKey, pinWaiting, startPin, type PinBox } from "./pin.ts";
import { addSaved, changeSaved, dropAsk, dropSaved, loadSnippets, shiftSaved, snipNewKey, snippetKey, startSnippets, type SnippetBox, type SnippetNew } from "./snippets.ts";
import { switchFor, type AgentSwitch } from "./agent-switch.ts";
import { answerApproval, approvalChoice, readApproval, type PaneApproval } from "./approval.ts";
import { readConsoleBadge, type ConsoleBadge } from "./console-badge.ts";
import { atOffers, atTab, loadAtProjects } from "./at-projects.ts";
import { atPrefix, type AtProject } from "../web/src/atProjects.ts";
import { coalesce } from "./coalesce.ts";
import { askBlocked, askKey, readAsk, sendAsk, type PaneAsk } from "./ask.ts";
import { clearAsk, clearPane } from "./clear.ts";
import { notShared, sharedLink, stopSharing, stopSharingAsk } from "./share.ts";
import { flipFlag, type PaneFlag } from "./pane-flags.ts";
import { narrowNote, stepNarrow, type Narrow } from "./pane-narrow.ts";
import { closeAgent, closePrompt, removePane } from "./close.ts";
import { RELAUNCH_KEYS, relaunchAsk, relaunchPane } from "./relaunch.ts";
import { modeChip, modeSaid, nextMode, REPLY_MODE_KEY, sentText } from "./reply-mode.ts";
import { KEYS_EXIT, keysRefusal, paneKeyBody, pressKey } from "./pane-keys.ts";
import { isShellPane, keyRoute, lineRefusal, runLine } from "./shell-pane.ts";
import { recallStep, recentChip, type Recall } from "./shell-recent.ts";
import { screenRows } from "./screen-tail.ts";
import { finishCommand } from "./shell-complete.ts";
import { handoverAsk, handoverTarget } from "./handover.ts";
import { canResume, resumeAsk, resumePath } from "./resume-read.ts";
import { paneSession } from "./pane-transcript.ts";
import { changedRows, parentDirPath, type ExplorerDir, type ExplorerFile } from "../web/src/explorerLogic.ts";
import { stepPane } from "./pane-step.ts";
import { goneNote } from "./pane-gone.ts";
import { afterSendNote, afterSendTarget, cycleAfterSend, type AfterSend } from "./after-send.ts";
import { otherWaiting, type OtherWaiting } from "./other-waiting.ts";
import { projectChips, projectNote, stepProject } from "./project-filter.ts";
import type { PaneGroup } from "../web/src/groupPanes.ts";
import { nextOffer, paneSuggestion, sendSuggestion } from "./suggest.ts";
import { isWaiting, nextWaiting } from "./next-waiting.ts";
import { forwardTell } from "./tell.ts";
import { queuedMove } from "./queued.ts";
import { askBoxKey, askSteward, openProposal, sendProposal, stewardWorking, type StewardReport } from "./steward.ts";
import { renameKey, renameToast, startRename, type Renaming } from "./rename.ts";
import { hitPath, searchKey, searchPicks, searchSessions, startSearch, type SearchState } from "./content-search.ts";
import { ALERTS_PATH, alertsKey, alertTarget, CLEAR_ALERTS_QUESTION, shownAlerts, startAlerts, type AlertsState } from "./alerts.ts";
import { changeFolders, foldersKey, readFolders, setFolders, startFolders, type FoldersState } from "./project-folders.ts";
import { afterPath, JUMP_BAD, jumpKey, spanPath, startJump, timePath, whenOf, type Jump } from "./jump-time.ts";
import { clearReadNotices, CLEAR_READ_QUESTION, markNotices, NOTICES_PATH, noticesKey, setNotices, shownNotices, startNotices, unreadNotices, type Notice, type NoticesState } from "./os-notices.ts";
import { applySetting, readSettings, settingsKey, type SettingsState } from "./alert-settings.ts";
import { breakdownKey, breakdownPath, startBreakdown, type BreakdownState } from "./breakdown.ts";
import { COMPACTIONS_PATH, compactionsKey, startCompactions, type CompactionsState, type CompactionSummary } from "./compactions.ts";
import { connectionOf, DEVICES_PATH, devicesKey, revoke, revokeOthersQuestion, revokeQuestion, setDevices, startDevices, type DeviceItem, type DevicesState } from "./devices.ts";
import { makePair } from "./pair-qr.ts";
import { changeSnooze, snoozeEnd, SNOOZE_PATH } from "./snooze.ts";
import { PINS_PATH, pinPath, pinsKey, shownPins, startPins, type PinsState } from "./pins.ts";
import type { AlertItem, Pin, ProjectDetail, SystemInfo } from "../web/src/types.ts";
import { openIn, projectsKey, sendNote, shownProjects, startProjects, type ProjectsState, type ProjectsStep } from "./projects.ts";
import { detailKey, detailPath, type DetailPick } from "./project-detail.ts";
import { nextRoutineFilter, routineNames } from "./routine-filter.ts";
import { findRunPane, historyLines, outputLines, type RoutineHistoryRun, type RunSession, type StepOutput } from "./routine-history.ts";
import { draftRoutineChange } from "./routine-draft.ts";
import { editRoutineFile, routineFileEdited, routineFileLines, routineFilePath, type RoutineFileState } from "./routine-file.ts";
import { optionsKey, type OptionsState } from "./routine-options.ts";
import { createRoutineFile, draftNewRoutine } from "./routine-new.ts";
import { holdAsk, holdDone, holdRoutine, type Hold } from "./routine-hold.ts";
import { spendLabel, type RoutineSpendRow } from "./routine-spend.ts";
import { issueAt } from "./monitor.ts";
import { lineRequest, PLAN_PATH, planKey, planRequest, settingsRequest, startPlan, talkRequest, type PlanState } from "./monitor-plan.ts";
import type { PlanData } from "../web/src/monitorLogic.ts";
import { linePaneKey, linePaneRequest, startLinePane } from "./plan-pane.ts";
import { scopeKey, scopeRequest, startScope } from "./plan-scope.ts";
import { nextProject, sendTask, stepStatus, taskAsk, taskTarget, tasksPath, type TaskList, type TaskStatus } from "./tasks.ts";
import { fetchSubAgents, startSubAgents, subAgentKey, type SubAgentPick } from "./subagents.ts";
import { fetchImages, imageKey, saveImage, type ImagePick } from "./pane-images.ts";
import { translateReply, viLines, type ViState } from "./vi.ts";
import { setTaskStatus, startStatusPick, statusKey, type TaskStatusPick } from "./task-status.ts";
import { addNote, noteKey, startTaskDetail, taskDetailLines, taskDetailPath, type TaskDetailState } from "./task-detail.ts";
import type { TaskDetail } from "../web/src/types/task.ts";
import type { MonitorData } from "../web/src/monitorLogic.ts";
import { RANGES, TABS, listedPanes, listedSessions, liveRuns, transcriptLines, type Tab } from "./views.ts";
import { findHits, hitAt } from "./find.ts";
import { copyToClipboard } from "./clipboard.ts";
import { exportSession } from "./copy-session.ts";
import { blockAt } from "./code-run.ts";
import { consoleKey, consoleLines, consolePath, historyPath, runningRun, shownPicks, startConsole, type ConsoleRun, type ConsoleState } from "./console.ts";
import { moveVisual, selectedRange, selectedText, type VisualSel } from "./visual.ts";
import { editKey, newEdit, newMacros, type Edit, type Step } from "./line-edit.ts";
import { routeAsk, routeConfirm, routeDecline, routeHealth, routeKey, startRoute, type RouteState } from "./route.ts";
import { where } from "./usage-context.ts";
import type { TuiUsage } from "./usage.ts";

export type Mode =
  | { k: "list" }
  | {
      k: "pane";
      id: string;
      title: string;
      lines: string[];
      typing: string | null;
      ed?: Edit;
      later?: Later;
      model?: ModelBox;
      open?: OpenBox;
      pin?: PinBox;
      naming?: Renaming;
      attach?: AttachBox;
      snip?: SnippetBox;
      snipNew?: SnippetNew;
      approval?: PaneApproval;
      ask?: PaneAsk;
      consoleBadge?: ConsoleBadge;
      keys?: boolean;
      visual?: VisualSel;
      find?: { query: string; index: number; typing: boolean };
      recall?: Recall;
      from: number;
      at?: number;
    }
  | ({ k: "agent" } & AgentSwitch)
  | ({ k: "projects" } & ProjectsState)
  | ({ k: "console"; back: Mode } & ConsoleState)
  | { k: "queued"; id: string; title: string; items: Queued[]; sel: number }
  | ({ k: "steward"; id: string | null; title: string; from: number; at?: number; asking?: { text: string }; naming?: Renaming } & StewardReport)
  | { k: "git"; id: string; title: string; repo: GitRepo | null; sel: number; from: number; at?: number; back: Mode; msg?: string; filter?: string; filtering?: boolean }
  | ({ k: "gitlog"; id: string; title: string; back: Mode } & GitLogState)
  | ({ k: "commit"; id: string; title: string; back: Mode } & CommitView)
  | ({ k: "diff"; id: string; title: string; from: number; at?: number; commit?: string; routine?: string; back: Mode } & GitDiffBody)
  | ({ k: "docs"; id: string; title: string; back: Mode } & DocsState)
  | ({ k: "branches"; id: string; title: string; back: Extract<Mode, { k: "git" }> } & BranchesState)
  | ({ k: "explorer"; back: Mode } & ExplorerState)
  | { k: "read"; id: string; title: string; entries: Entry[]; cursor: number | null; from: number; at?: number; back?: Mode; typing?: string | null; ed?: Edit; jump?: Jump; codeAt?: number }
  | { k: "flow"; routine: string; from: number; at?: number }
  | { k: "history"; routine: string; runs: RoutineHistoryRun[]; sel: number }
  | { k: "output"; routine: string; runKey: string; steps: StepOutput[]; md: boolean; from: number; at?: number; back?: Mode }
  | ({ k: "routineFile" } & RoutineFileState)
  | ({ k: "options" } & OptionsState)
  | { k: "gate"; form: Form }
  | ({ k: "search" } & SearchState)
  | ({ k: "pins" } & PinsState)
  | ({ k: "alerts" } & AlertsState)
  | ({ k: "devices" } & DevicesState)
  | ({ k: "compactions" } & CompactionsState)
  | ({ k: "breakdown" } & BreakdownState)
  | ({ k: "settings" } & SettingsState)
  | ({ k: "plan" } & PlanState)
  | ({ k: "pcNotices" } & NoticesState)
  | ({ k: "folders" } & FoldersState)
  | ({ k: "task"; title: string } & TaskDetailState)
  | ({ k: "taskStatus"; back: Mode } & TaskStatusPick)
  | ({ k: "subagents"; id: string; title: string; back: Extract<Mode, { k: "read" }> } & SubAgentPick)
  | ({ k: "images"; id: string; title: string; back: Extract<Mode, { k: "pane" }> } & ImagePick)
  | ({ k: "vi"; title: string; back: Extract<Mode, { k: "pane" }> } & ViState)
  | ({ k: "route"; back: Mode } & RouteState)
  | { k: "confirm"; text: string; back?: Mode; run: () => Promise<void> };

function scrollKey(m: { from: number; at?: number }, fallbackBottom: number, page: number, k: string): boolean {
  const at = m.from >= 1e9 ? (m.at ?? fallbackBottom) : m.from;
  const half = Math.max(1, Math.floor(page / 2));
  if (k === "up" || k === "k") m.from = Math.max(0, at - 1);
  else if (k === "down" || k === "j") m.from = at + 1;
  else if (k === "ctrl-u") m.from = Math.max(0, at - half);
  else if (k === "ctrl-d") m.from = at + half;
  else if (k === "pgup") m.from = Math.max(0, at - page);
  else if (k === "pgdn") m.from = at + page;
  else if (k === "g") m.from = 0;
  else if (k === "G") m.from = Number.MAX_SAFE_INTEGER;
  else return false;
  return true;
}

// Named keys forwarded from an open TUI pane to `/api/panes/:id/key`. Enter maps to itself: the usage log saw it rage-tapped
// in an open pane, where the key did nothing — a person pressing Enter means the pane to take it, as `e` does.
const PANE_KEYS: Record<string, string> = { enter: "Enter", e: "Enter", x: "Escape", c: "C-c", t: "Tab", tab: "Tab", "shift-tab": "BTab", y: "y", n: "n" };

export class App {
  tab: Tab = "panes";
  mode: Mode = { k: "list" };
  sel: Record<Tab, number> = { panes: 0, inbox: 0, sessions: 0, stats: 0, monitor: 0, tasks: 0 };
  showAll = false;
  /** The PC's notifications nobody has read, for the Inbox tab's badge; a missed read keeps the last count. */
  noticeUnread = 0;
  /** The folder the Panes list is limited to, null for all of them. */
  project: string | null = null;
  /** The chip `f` put on the Panes list (Needs you, Suggested, Alibaba), null for none. */
  narrow: Narrow | null = null;
  /** The folder the global Console ran in last, so `~` comes back to it. */
  private consoleProject: string | null = null;
  /** `B` in an open pane; kept for the session only, as the TUI has no settings file of its own. */
  afterSend: AfterSend = "stay";
  /** The projects opened from the text client lately, newest first, so the next Open a project lists them first as the phone does. */
  private recentProjects: string[] = [];
  /** The commands run in shell panes from the text client lately, newest first, which Tab in a command box finishes a line from first. */
  private recentCommands: string[] = [];
  filter: Record<"panes" | "sessions", string> = { panes: "", sessions: "" };
  filtering = false;
  renaming: Renaming | null = null;
  /** The model typed for every listed pane (`M` on the Panes list), or null. */
  bulkModel: BulkBox | null = null;
  panes: Pane[] = [];
  gates: GateItem[] = [];
  runs: RoutineRun[] = [];
  known: KnownRoutine[] = [];
  sessions: SessionRow[] = [];
  openSessions = new Map<string, OpenSession>();
  stats: AgentTotal[] = [];
  monitor: MonitorData | null = null;
  taskList: TaskList | null = null;
  taskStatus: TaskStatus = "todo";
  taskProject = "";
  routineSpend: RoutineSpendRow[] = [];
  private spend: { today: Map<string, RoutineSpendRow>; week: Map<string, RoutineSpendRow> } = { today: new Map(), week: new Map() };
  private spendAt = 0;
  range: StatsRange = "7d";
  quota: Quota | null = null;
  autopilotUntil: number | null = null;
  snoozeUntil: number | null = null;
  inProcessPanes = false;
  /** What the host's battery, CPU, RAM and disk have low, as the header says it; empty while all is well. */
  systemLow = "";
  toast: { text: string; bad: boolean } | null = null;
  quit = false;
  usage: TuiUsage | null = null;
  edit: ((text: string, file: string) => Promise<string>) | null = null; // the person's editor; only a real terminal has one
  private wording: { owner: object; pick: WordingPick } | null = null; // the tone row open under a message box
  private lastTone: Tone = DEFAULT_TONE;
  private replyModes = new Map<string, ReplyMode>(); // the answer style chosen with Ctrl-O, by pane
  private checked: { owner: object; issues: WordingIssue[] } | null = null; // the issue rows open under a message box
  private atProjects: AtProject[] | null = null; // read when the first @ is typed in a message box, then kept
  private atAsked = false; // the read is under way or failed, so each key typed meanwhile does not start another
  private worded: { box: object; before: string; after: string } | null = null; // the last rewrite, so Ctrl-T then u can undo it
  private editReg = ""; // what the message box last yanked or cut, kept for the next box
  private editMacros = newMacros(); // the macros recorded in message boxes, kept for the next box
  private pasted = false;
  private pinFor: string | null = null; // the pane whose account pin is waiting for an idle agent
  private modelFor: string | null = null; // the pane whose model change is waiting for an idle agent
  private compactFor: string | null = null; // the pane whose compaction is waiting for an idle agent

  constructor(
    readonly api: Api,
    readonly size: () => { w: number; h: number },
    private readonly redraw: () => void,
  ) {}

  say(text: string, bad = false): void {
    this.toast = { text, bad };
    this.redraw();
  }

  /** `handled` takes a failure's message first: true means the caller dealt with it, so no toast. */
  private async run<T>(job: () => Promise<T>, handled?: (message: string) => boolean): Promise<T | undefined> {
    try {
      return await job();
    } catch (err) {
      if (!handled?.((err as Error).message)) this.say((err as Error).message, true);
      return undefined;
    }
  }

  /** The lists, one read at a time: a tick that finds one running skips, a call after an action reruns it once the running one ends. */
  poll = coalesce(() => this.pollOnce());

  private async pollOnce(): Promise<void> {
    const [panes, gates, runs, quota, ap, snooze, system, pc] = await Promise.all([
      this.run(() => this.api.get<{ panes?: Pane[] } | Pane[]>("/api/panes")),
      this.run(() => this.api.get<{ gates: GateItem[] }>("/api/gates")),
      this.run(() => this.api.get<{ runs: RoutineRun[]; known?: KnownRoutine[] }>("/api/routines")),
      this.run(() => this.api.get<Quota>("/api/quota")),
      this.run(() => this.api.get<{ active: boolean; settings: { until: number | null } }>("/api/autopilot")),
      this.api.get<{ until?: unknown }>(SNOOZE_PATH).catch(() => undefined), // a missing answer keeps what the header shows
      this.api.get<Partial<SystemInfo>>("/api/system").catch(() => undefined),
      this.api.get<{ unread?: unknown }>(NOTICES_PATH).catch(() => undefined),
    ]);
    if (typeof pc?.unread === "number") this.noticeUnread = pc.unread;
    if (panes) this.panes = Array.isArray(panes) ? panes : (panes.panes ?? []);
    if (gates) this.gates = gates.gates.filter((g) => g.status === "open");
    if (runs) (this.runs = runs.runs), (this.known = runs.known ?? this.known);
    if (quota) this.quota = quota;
    if (ap) this.autopilotUntil = ap.active ? ap.settings.until : null;
    if (snooze) this.snoozeUntil = snoozeEnd(snooze);
    if (system) (this.inProcessPanes = panesInProcess(system)), (this.systemLow = systemNotice(system));
    void this.loadSpend();
    if (this.tab === "monitor" && this.mode.k === "list") void this.loadMonitor(); // the list is the one thing here that moves while it is watched
    if (this.mode.k === "plan") void this.loadPlan(this.mode); // a plan being written or run appears without a keypress
    if (this.tab === "tasks" && this.mode.k === "list") void this.loadTasks();
    this.redraw();
  }

  spendLabel(routine: string): string {
    return spendLabel(this.spend.today.get(routine), this.spend.week.get(routine));
  }

  /** Once a minute, off the poll's path: the server's first answer after a restart is slow, and the Inbox is usable without it. */
  private async loadSpend(): Promise<void> {
    if (Date.now() - this.spendAt < 60_000) return;
    this.spendAt = Date.now();
    const get = (range: string) => this.api.get<{ routines?: RoutineSpendRow[] }>(`/api/stats/routines?range=${range}`).then((r) => new Map((r.routines ?? []).map((x) => [x.routine, x])), () => undefined);
    const [today, week] = await Promise.all([get("today"), get("7d")]);
    if (!today || !week) return;
    this.spend = { today, week };
    this.redraw();
  }

  async loadSessions(): Promise<void> {
    const [r, open] = await Promise.all([
      this.run(() => this.api.get<{ sessions: SessionRow[] }>("/api/sessions?limit=60&children=0")), // this client lists no sub-agents, most of the body
      this.api.get<{ sessions?: OpenSession[] }>("/api/sessions/open").catch(() => null),
    ]);
    if (r) this.sessions = r.sessions;
    if (open?.sessions) this.openSessions = new Map(open.sessions.map((o) => [o.id, o]));
    this.redraw();
  }

  async loadStats(): Promise<void> {
    const range = this.range;
    const [r, routines] = await Promise.all([this.run(() => this.api.get<{ agents: AgentTotal[] }>(`/api/stats/summary?range=${range}`)), this.api.get<{ routines: RoutineSpendRow[] }>(`/api/stats/routines?range=${range}`).catch(() => null)]);
    if (r && range === this.range) (this.stats = r.agents), (this.routineSpend = routines?.routines ?? []);
    this.redraw();
  }

  async loadTasks(): Promise<void> {
    const status = this.taskStatus;
    const project = this.taskProject;
    const r = await this.run(() => this.api.get<TaskList>(tasksPath(status, project)));
    if (r && status === this.taskStatus && project === this.taskProject) (this.taskList = r), (this.taskProject = r.project); // a slow answer to a status the person has left is not theirs
    this.redraw();
  }

  /** Changing what the Tasks tab lists drops the old rows, so the screen never shows one status under another's name. */
  private async setTaskView(status: TaskStatus, project: string): Promise<void> {
    (this.taskStatus = status), (this.taskProject = project), (this.taskList = null), (this.sel.tasks = 0);
    await this.loadTasks();
  }

  async loadMonitor(): Promise<void> {
    const r = await this.run(() => this.api.get<MonitorData>("/api/monitor"));
    if (r) this.monitor = r;
    this.redraw();
  }

  /** The open pane or console, one read at a time (see coalesce): the timer passes `true`, a key press does not. */
  peek = coalesce(() => this.readOpen());

  private async readOpen(): Promise<void> {
    if (this.mode.k === "console") return this.loadConsole(this.mode); // a running command prints while it is watched
    if (this.mode.k !== "pane") return;
    const id = this.mode.id;
    const agent = this.panes.find((p) => p.paneId === id)?.agent ?? null;
    // The screen and the pane's dialogs are three reads of the server; started together a key press waits for the slowest, not the sum.
    const dialogs = Promise.all([readApproval(this.api, id, agent, this.mode.approval), readAsk(this.api, id, agent, this.mode.ask), readConsoleBadge(this.api, id, this.mode.consoleBadge)]);
    const r = await this.run(() => this.api.get<{ lines: string }>(`/api/panes/${encodeURIComponent(id)}/screen?lines=80&color=1`), (msg) => this.leaveGone(id, msg));
    const shown = !!r && this.mode.k === "pane" && this.mode.id === id;
    if (shown) {
      this.mode.lines = screenRows(r.lines, agent);
      this.redraw();
    }
    const [approval, ask, badge] = await dialogs;
    if (shown && this.mode.k === "pane" && this.mode.id === id) (this.mode.approval = approval), (this.mode.ask = ask), (this.mode.consoleBadge = badge), this.redraw(); // a failed screen read leaves the dialogs as they were, too
  }

  /** True when `msg` says pane `id` is gone for good: if it is still the open pane the list opens, re-read so the pane leaves it. */
  private leaveGone(id: string, msg: string): boolean {
    const note = goneNote(msg);
    if (!note) return false;
    if (this.mode.k === "pane" && this.mode.id === id) {
      this.mode = { k: "list" };
      this.say(note, true);
      void this.poll();
    }
    return true;
  }

  private async older(): Promise<void> {
    const m = this.mode;
    if (m.k !== "read" || m.cursor === null) return;
    const r = await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(`/api/sessions/${encodeURIComponent(m.id)}?before=${m.cursor}&limit=40`));
    if (r && this.mode === m) {
      m.entries = [...r.entries, ...m.entries];
      m.cursor = r.cursor;
      m.from = 0;
      this.redraw();
    }
  }

  /** The agent in a pane, if any: only those have a transcript, as only those show the phone's Transcript button. */
  paneAgent(id: string): string | null {
    return this.panes.find((p) => p.paneId === id)?.agent ?? null;
  }

  /** The chip a pane's message box hint starts with, saying the style its next message carries. */
  modeChip(id: string): string {
    return this.paneAgent(id) ? modeChip(this.replyModes.get(id)) : isShellPane(this.panes, id) ? recentChip(this.recentCommands) : "";
  }

  /** The panes the Panes list shows: the agent filter, the project picked with `[` and `]`, then the search words. */
  private listed(): Pane[] {
    return listedPanes(this.panes, this.showAll, this.filter.panes, this.project, this.narrow);
  }

  /** The footer's words for the chip `f` put on, counted over the agent filter as the phone's chips are. */
  narrowNote(): string {
    return narrowNote(filterPanes(this.panes, this.showAll), this.narrow);
  }

  /** The projects `[` and `]` walk through on the Panes list. */
  chips(): PaneGroup[] {
    return projectChips(this.panes, this.showAll);
  }

  private selectedPane(): Pane | undefined {
    return this.listed()[this.sel.panes];
  }

  /** `p` and `P` on a routine row: pause its routine for a day or a week, or resume it when it is on hold; each asks first. */
  private holdSelected(hold: Hold): void {
    const r = liveRuns(this.runs)[this.sel.inbox - this.gates.length];
    if (!r) return this.say("Pick a routine row first.", true);
    const { text, action } = holdAsk(r, this.known, hold);
    this.mode = {
      k: "confirm",
      text,
      run: async () => {
        if (await this.run(() => holdRoutine(this.api, r.routine, action, hold).then(() => true))) {
          this.say(holdDone(r.routine, action, hold));
          // The engine records a hold a moment after it is asked; the first read would still show the old state.
          setTimeout(() => void this.poll(), 2500).unref?.();
          await this.poll();
        }
      },
    };
  }

  private async openPane(p: Pane): Promise<void> {
    this.mode = { k: "pane", id: p.paneId, title: p.name ?? p.cwd.split("/").pop() ?? p.paneId, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    await this.peek();
  }

  private async open(): Promise<void> {
    if (this.tab === "panes") {
      const p = this.selectedPane();
      if (p) await this.openPane(p);
    } else if (this.tab === "inbox") {
      const g = this.gates[this.sel.inbox];
      if (g) await this.openGate(g);
      else {
        const r = liveRuns(this.runs)[this.sel.inbox - this.gates.length];
        if (!r) return;
        const action = r.status === "failed" ? "retry" : "stop";
        const verb = action === "retry" ? "Retry" : "Stop";
        const done = action === "retry" ? "Retrying" : "Stopped";
        this.mode = {
          k: "confirm",
          text: `${verb} routine "${r.routine}"? (y/n)`,
          run: async () => {
            if (await this.run(() => this.api.post(`/api/routines/${encodeURIComponent(r.routine)}/${action}`))) {
              this.say(`${done} ${r.routine}.`);
              await this.poll();
            }
          },
        };
      }
    } else if (this.tab === "tasks") {
      const list = this.taskList;
      const task = list?.tasks[this.sel.tasks];
      if (!list || !task) return;
      const p = taskTarget(this.panes, task, list);
      if (!p) return this.say("No agent is open in that project.", true);
      this.mode = {
        k: "confirm",
        text: taskAsk(task, p),
        run: async () => {
          if (await this.run(() => sendTask(this.api, task, list, p))) this.say(`Sent ${task.task_id}.`);
        },
      };
    } else if (this.tab === "monitor") {
      const id = issueAt(this.monitor, this.sel.monitor)?.paneId;
      const p = id ? this.panes.find((x) => x.paneId === id) : undefined;
      if (p) await this.openPane(p);
      else if (id) this.say("That pane has closed.", true);
    } else {
      const s = listedSessions(this.sessions, this.filter.sessions)[this.sel.sessions];
      if (!s) return;
      const r = await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(`/api/sessions/${encodeURIComponent(s.id)}?limit=60`));
      if (r) this.mode = { k: "read", id: s.id, title: s.title || s.project, entries: r.entries, cursor: r.cursor, from: Number.MAX_SAFE_INTEGER };
    }
    this.redraw();
  }

  private async answer(f: Form): Promise<void> {
    const body = answerOf(f);
    if (!body) return this.say("That answer is not valid yet.", true);
    if (await this.run(() => this.api.post(`/api/gates/${encodeURIComponent(f.gate.id)}/answer`, body))) {
      this.mode = { k: "list" };
      this.say("Answered.");
      await this.poll();
    }
  }

  private startPane(prompt: string, path: string, body: unknown, msg: (paneId: string) => string): void {
    this.mode = {
      k: "confirm",
      text: prompt,
      run: async () => {
        const r = await this.run(() => this.api.post<{ paneId: string }>(path, body));
        if (r) (this.tab = "panes"), this.say(msg(r.paneId)), await this.poll();
      },
    };
  }

  private handover(): void {
    const s = listedSessions(this.sessions, this.filter.sessions)[this.sel.sessions];
    const to = s?.agent === "omp" ? "agy" : s?.agent === "agy" ? "omp" : null;
    if (!s || !to) return this.say("Only omp and agy sessions can be handed over.", true);
    this.startPane(`Hand "${s.title || s.project}" over to ${to}? (y/n)`, `/api/sessions/${encodeURIComponent(s.id)}/handover`, { to }, (id) => `Started ${to} in pane ${id}.`);
  }

  private handoverPane(m: Extract<Mode, { k: "read" }>, which: 0 | 1): void {
    const t = handoverTarget(m.back?.k === "pane" ? this.paneAgent(m.back.id) : null, which);
    if ("refuse" in t) return this.say(t.refuse, true);
    this.startPane(handoverAsk(m.title.replace(/ · transcript$/, ""), t.to), `/api/sessions/${encodeURIComponent(m.id)}/handover`, { to: t.to }, (id) => `Started ${t.to} in pane ${id}.`);
  }

  private resume(): void {
    const s = listedSessions(this.sessions, this.filter.sessions)[this.sel.sessions];
    if (!s) return;
    this.startPane(resumeAsk(s.title || s.project, s, this.panes), resumePath(s.id), {}, (id) => `Resumed ${s.agent} in pane ${id}.`);
  }

  /** `R` in a session's transcript: a session already open in a pane just opens it (the phone shows Open pane instead of Resume); otherwise ask, start it and open the new pane. */
  private async resumeRead(m: Extract<Mode, { k: "read" }>): Promise<void> {
    if (this.openSessions.has(m.id)) return this.openSessionPane(m.id);
    const s = this.sessions.find((x) => x.id === m.id);
    this.mode = {
      k: "confirm",
      back: m,
      text: resumeAsk(m.title, s, this.panes),
      run: async () => {
        const r = await this.run(() => this.api.post<{ paneId: string }>(resumePath(m.id), {}));
        if (!r) return;
        await this.poll();
        const p = this.panes.find((x) => x.paneId === r.paneId);
        if (!p) return void ((this.tab = "panes"), (this.mode = { k: "list" }), this.say(`Resumed in pane ${r.paneId}.`));
        await this.openPane(p);
      },
    };
  }

  private closeSelected(): void {
    const p = this.selectedPane();
    const text = closePrompt(p);
    if (!p || !text) return this.say("No pane is selected.", true);
    this.mode = {
      k: "confirm",
      text,
      run: async () => {
        const note = await this.run(() => (p.agent ? closeAgent : removePane)(this.api, p));
        if (note) this.say(note), await this.poll();
      },
    };
  }

  private closeOpen(id: string): void {
    const p = this.panes.find((x) => x.paneId === id);
    const text = closePrompt(p);
    if (!p || !text) return this.say("This pane is gone.", true);
    this.mode = {
      k: "confirm",
      text,
      run: async () => {
        const note = await this.run(() => (p.agent ? closeAgent : removePane)(this.api, p));
        if (note) this.say(note), await this.poll();
      },
    };
  }

  private async togglePin(): Promise<void> {
    const p = this.selectedPane();
    if (!p) return;
    const pinned = p.pinnedAt === null;
    if (await this.run(() => this.api.post(`/api/panes/${encodeURIComponent(p.paneId)}/pin`, { pinned }))) {
      this.say(pinned ? `Pinned ${paneTitle(p)}.` : `Unpinned ${paneTitle(p)}.`);
      await this.poll();
    }
  }

  private async toggleWatch(): Promise<void> {
    const p = this.selectedPane();
    if (!p) return;
    const on = !p.watching;
    if (await this.run(() => this.api.post(`/api/panes/${encodeURIComponent(p.paneId)}/watch`, { on }))) {
      this.say(on ? `Watching ${paneTitle(p)}.` : `Stopped watching ${paneTitle(p)}.`);
      await this.poll();
    }
  }

  private async saveName(r: Renaming): Promise<void> {
    const p = this.panes.find((x) => x.paneId === r.id);
    if (p && (await this.run(() => this.api.post(`/api/panes/${encodeURIComponent(r.id)}/name`, { name: r.text })))) {
      this.say(renameToast(r.text, p));
      await this.poll();
    }
  }

  private openBulkModel(): void {
    const n = bulkTargets(this.listed()).length;
    if (n === 0) return this.say("No omp or Claude Code pane is listed to change.", true);
    const box: BulkBox = { text: "", count: n };
    this.bulkModel = box;
    void loadModels(this.api).then((models) => void (box.models = models));
  }

  /** Enter sends the pick once to every listed omp or Claude Code pane; the server leaves a working one alone, so nothing is waited for. */
  private async bulkModelKey(box: ModelBox, k: string): Promise<void> {
    const step = modelKey(box, k);
    if (step === "typing") return;
    this.bulkModel = null;
    if (step === "cancel") return;
    const targets = bulkTargets(this.listed());
    const note = await this.run(() => changeAll(this.api, targets, step.model));
    if (note) this.say(note), await this.poll();
  }

  private async autopilot(): Promise<void> {
    const on = this.autopilotUntil === null;
    await this.run(() => this.api.post("/api/autopilot", { minutes: on ? 240 : 0 }));
    this.say(on ? "Autopilot on for 4 hours." : "Autopilot off.");
    await this.poll();
  }

  private async snooze(minutes: 60 | 240): Promise<void> {
    const done = await this.run(() => changeSnooze(this.api, this.snoozeUntil, minutes));
    if (!done) return;
    this.snoozeUntil = done.until;
    this.say(done.note);
  }

  /** `pasted`: the key came in one write with others, so it is not a command to the usage log. */
  key(k: string, pasted = false): void {
    this.usage?.screen(where(this));
    this.usage?.key(k, where(this), pasted);
    this.pasted = pasted;
    const done = this.dispatch(k);
    // A key that waits for the server (opening Stats) has already changed the screen; the visit starts when the key did, not when the answer came.
    this.usage?.screen(where(this));
    void done.then(() => {
      this.usage?.screen(where(this));
      this.redraw();
    });
  }

  private async dispatch(k: string): Promise<void> {
    const m = this.mode;
    // In keys mode ^C is the agent's interrupt, so it must not end the client.
    if (k === "ctrl-c" && !(m.k === "pane" && m.keys)) return void (this.quit = true);
    this.toast = null;
    if (m.k === "confirm") {
      this.mode = m.back ?? { k: "list" };
      if (k === "y") await m.run();
      return;
    }
    if (m.k === "gate") {
      const f = m.form;
      if (k === "esc") this.mode = { k: "list" };
      else if (f.gate.input === "text") {
        if (k === "enter") await this.answer(f);
        else if (k === "backspace") f.typed = [...f.typed].slice(0, -1).join("");
        else if ([...k].length === 1) f.typed += k;
      } else if (k === "up" || k === "k") f.cursor = Math.max(0, f.cursor - 1);
      else if (k === "down" || k === "j") f.cursor = Math.min(f.gate.options.length - 1, f.cursor + 1);
      else if (k === " ") toggle(f);
      else if (k === "enter") await this.answer(f);
      else await this.openGateDiff(m, k);
      return;
    }
    if (m.k === "pane") return this.paneKey(m, k);
    if (m.k === "route") return this.routeModeKey(m, k);
    if (m.k === "queued") return this.queuedKey(m, k);
    if (m.k === "steward") return this.stewardKey(m, k);
    if (m.k === "agent") return this.agentKey(m, k);
    if (m.k === "projects") return this.projectsKey(m, k);
    if (m.k === "console") return this.consoleKey(m, k);
    if (m.k === "search") return this.searchKey(m, k);
    if (m.k === "pins") return this.pinsKey(m, k);
    if (m.k === "alerts") return this.alertsKey(m, k);
    if (m.k === "devices") return this.devicesKey(m, k);
    if (m.k === "compactions") return this.compactionsKey(m, k);
    if (m.k === "breakdown") return this.breakdownKey(m, k);
    if (m.k === "settings") return this.settingsKey(m, k);
    if (m.k === "plan") return this.planKey(m, k);
    if (m.k === "pcNotices") return this.noticesKey(m, k);
    if (m.k === "folders") return this.foldersKey(m, k);
    if (m.k === "task") return this.taskKey(m, k);
    if (m.k === "taskStatus") return this.taskStatusKey(m, k);
    if (m.k === "subagents") return this.subAgentsKey(m, k);
    if (m.k === "images") return this.imagesKey(m, k);
    if (m.k === "vi") return this.viKey(m, k);
    if (m.k === "read") return this.readKey(m, k);
    if (m.k === "git") return this.gitKey(m, k);
    if (m.k === "gitlog") return this.gitLogKey(m, k);
    if (m.k === "commit") return this.commitKey(m, k);
    if (m.k === "diff") return this.diffKey(m, k);
    if (m.k === "docs") return this.docsKey(m, k);
    if (m.k === "branches") return this.branchesKey(m, k);
    if (m.k === "explorer") return this.explorerKey(m, k);
    if (m.k === "flow") return this.flowKey(m, k);
    if (m.k === "routineFile") return this.routineFileKey(m, k);
    if (m.k === "options") return this.optionsKey(m, k);
    if (m.k === "history") return this.historyKey(m, k);
    if (m.k === "output") return this.outputKey(m, k);
    if (this.bulkModel) return this.bulkModelKey(this.bulkModel, k);
    if (this.renaming) {
      const r = this.renaming;
      const done = renameKey(r, k);
      if (done !== "typing") this.renaming = null;
      if (done === "save") await this.saveName(r);
      return;
    }
    if (this.filtering && (this.tab === "panes" || this.tab === "sessions")) {
      if (k === "esc") {
        this.filter[this.tab] = "";
        this.filtering = false;
      } else if (k === "enter") this.filtering = false;
      else if (k === "backspace") {
        if (this.filter[this.tab] === "") this.filtering = false;
        else {
          this.filter[this.tab] = [...this.filter[this.tab]].slice(0, -1).join("");
          this.sel[this.tab] = 0;
        }
      } else if ([...k].length === 1) {
        this.filter[this.tab] += k;
        this.sel[this.tab] = 0;
      }
      const count = this.tab === "panes" ? this.listed().length : listedSessions(this.sessions, this.filter.sessions).length;
      this.sel[this.tab] = Math.min(this.sel[this.tab], Math.max(0, count - 1));
      return;
    }
    this.filtering = false;
    if (k === "q") return void (this.quit = true);
    if (k === "esc" && (this.tab === "panes" || this.tab === "sessions") && this.filter[this.tab] !== "") {
      this.filter[this.tab] = "";
      this.sel[this.tab] = 0;
      return;
    }
    if (k === "esc" && this.tab === "panes" && (this.project !== null || this.narrow !== null)) {
      this.project = null;
      this.narrow = null;
      this.sel.panes = 0;
      return;
    }
    const at = TABS.indexOf(this.tab);
    if (k === "tab" || k === "right" || k === "l") this.tab = TABS[(at + 1) % TABS.length]!;
    else if (k === "shift-tab" || k === "left" || k === "h" && this.tab !== "sessions") this.tab = TABS[(at + TABS.length - 1) % TABS.length]!;
    else if (k >= "1" && k <= String(TABS.length)) this.tab = TABS[Number(k) - 1]!;
    else if (k === "/" && (this.tab === "panes" || this.tab === "sessions")) {
      this.filtering = true;
      return;
    }
    else if (k === "up" || k === "k") this.sel[this.tab] = Math.max(0, this.sel[this.tab] - 1);
    else if (k === "down" || k === "j") this.sel[this.tab]++;
    else if (k === "ctrl-u" || k === "ctrl-d" || k === "pgup" || k === "pgdn") {
      const page = Math.max(3, Math.max(1, this.size().h - 5) - 1);
      const step = k === "ctrl-u" || k === "ctrl-d" ? Math.max(1, Math.floor(page / 2)) : page;
      this.sel[this.tab] = k === "ctrl-u" || k === "pgup" ? Math.max(0, this.sel[this.tab] - step) : this.sel[this.tab] + step;
    } else if (k === "g") this.sel[this.tab] = 0;
    else if (k === "G") this.sel[this.tab] = Number.MAX_SAFE_INTEGER;
    else if (k === "enter") await this.open();
    else if (k === "r") await Promise.all([this.poll(), this.tab === "sessions" ? this.loadSessions() : undefined, this.tab === "stats" ? this.loadStats() : undefined, this.tab === "monitor" ? this.loadMonitor() : undefined, this.tab === "tasks" ? this.loadTasks() : undefined]);
    else if ((k === "[" || k === "]") && this.tab === "tasks") {
      await this.setTaskView(stepStatus(this.taskStatus, k === "]" ? 1 : -1), this.taskProject);
    } else if (k === "p" && this.tab === "tasks") await this.setTaskView(this.taskStatus, nextProject(this.taskList, this.taskProject));
    else if (k === "v" && this.tab === "tasks") await this.openTask();
    else if (k === "s" && this.tab === "tasks") this.pickStatus();
    else if ((k === "[" || k === "]") && this.tab === "panes") {
      this.project = stepProject(this.chips(), this.project, k === "]" ? 1 : -1);
      this.sel.panes = 0;
      this.say(this.project === null ? "All projects." : projectNote(this.chips(), this.project));
    } else if ((k === "[" || k === "]") && this.tab === "stats") (this.range = RANGES[(RANGES.indexOf(this.range) + (k === "]" ? 1 : RANGES.length - 1)) % RANGES.length]!), (this.stats = []), (this.routineSpend = []), await this.loadStats();
    else if (k === "A") await this.autopilot();
    else if (k === "z" || k === "Z") await this.snooze(k === "z" ? 60 : 240);
    else if (k === "a" && this.tab === "panes") {
      this.showAll = !this.showAll;
      this.say(this.showAll ? "Showing all panes." : "Showing agent panes only.");
    } else if (k === "f" && this.tab === "panes") {
      this.narrow = stepNarrow(filterPanes(this.panes, this.showAll), this.narrow);
      this.sel.panes = 0;
      this.say(this.narrow === null ? "Showing every pane." : `Showing ${this.narrowNote()}.`);
    } else if (k === "o" && this.tab === "panes") await this.showProjects();
    else if (k === "X" && this.tab === "panes") this.closeSelected();
    else if (k === "p" && this.tab === "panes") await this.togglePin();
    else if (k === "n" && this.tab === "panes") {
      const p = this.selectedPane();
      if (p) this.renaming = startRename(p);
    }
    else if (k === "M" && this.tab === "panes") this.openBulkModel();
    else if (k === "w" && this.tab === "panes") await this.toggleWatch();
    else if (k === "s" && this.tab === "panes") await this.sendOffer();
    else if (k === "S" && this.tab === "panes") this.jumpToOffer();
    else if (k === "u" && this.tab === "panes") this.jumpToWaiting();
    else if (k === "R" && this.tab === "panes") this.openRoute();
    else if (k === "t" && this.tab === "panes") await this.openDeskSteward();
    else if (k === "h" && this.tab === "sessions") this.handover();
    else if (k === "R" && this.tab === "sessions") this.resume();
    else if (k === "f" && this.tab === "sessions") this.mode = { k: "search", ...startSearch() };
    else if (k === "P" && this.tab === "sessions") await this.openPins();
    else if (k === "~") await this.openConsole();
    else if (k === "!") await this.openAlerts();
    else if (k === "D") await this.openDevices();
    else if (k === "c" && this.tab === "stats") await this.openCompactions();
    else if (k === "b" && this.tab === "stats") await this.openBreakdown();
    else if (k === "W") await this.openSettings();
    else if (k === "P" && this.tab === "monitor") await this.openPlan();
    else if (k === "N") await this.openNotices();
    else if (k === "p" && this.tab === "sessions") {
      const s = listedSessions(this.sessions, this.filter.sessions)[this.sel.sessions];
      if (s) await this.openSessionPane(s.id);
    }
    else if (k === "a" && this.tab === "inbox") {
      const choice = switchFor(liveRuns(this.runs)[this.sel.inbox - this.gates.length], this.known);
      if (choice) this.mode = { k: "agent", ...choice };
      else this.say("That is not a run stopped by an agent's quota.", true);
    }
    else if (k === "O" && this.tab === "inbox") {
      const r = await okAll(this.gates, (path, body) => this.api.post(path, body));
      this.say(r.text, r.bad);
      await this.poll();
    }
    else if (k === "f" && this.tab === "inbox") {
      const r = liveRuns(this.runs)[this.sel.inbox - this.gates.length];
      if (r) this.mode = { k: "flow", routine: r.routine, from: 0 };
      else this.say("Pick a routine row first.", true);
    }
    else if ((k === "p" || k === "P") && this.tab === "inbox") this.holdSelected(k === "p" ? "1d" : "7d");
    else if (k === "n" && this.tab === "inbox") await this.newRoutine();
    else if (k === "F" && this.tab === "inbox") await this.openFolders();
    else if (k === "h" && this.tab === "inbox") {
      const r = liveRuns(this.runs)[this.sel.inbox - this.gates.length];
      if (r) await this.openHistory(r.routine);
      else this.say("Pick a routine row first.", true);
    }
    else if (k === "o" && this.tab === "sessions") {
      if (routineNames(this.sessions).length === 0) this.say("No routine has started a session here.");
      else (this.filter.sessions = nextRoutineFilter(this.sessions, this.filter.sessions)), (this.sel.sessions = 0);
    }
    if (this.tab === "sessions" && this.sessions.length === 0) await this.loadSessions();
    if (this.tab === "stats" && this.stats.length === 0) await this.loadStats();
    if (this.tab === "monitor" && !this.monitor) await this.loadMonitor();
    if (this.tab === "tasks" && !this.taskList) await this.loadTasks();
    const count = this.tab === "panes" ? this.listed().length : this.tab === "inbox" ? this.gates.length + liveRuns(this.runs).length : this.tab === "sessions" ? listedSessions(this.sessions, this.filter.sessions).length : this.tab === "monitor" ? (this.monitor?.issues.length ?? 0) : this.tab === "tasks" ? (this.taskList?.tasks.length ?? 0) : 0;
    this.sel[this.tab] = Math.min(this.sel[this.tab], Math.max(0, count - 1));
  }

  private async readKey(m: Extract<Mode, { k: "read" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5);
    const page = Math.max(3, view - 1);
    if (m.typing != null) return this.readTyping(m, k);
    if (m.jump) return this.readJump(m, m.jump, k);
    if (k === "i" && m.back?.k === "pane") m.typing = "";
    else if (k === "backspace") this.mode = { k: "list" }; // straight to the list, past the pane the transcript was opened from
    else if (k === "q" || k === "esc") {
      this.mode = m.back ?? { k: "list" };
      if (this.mode.k === "pane") await this.peek(); // the pane went on while the transcript was open
    } else if (scrollKey(m, Math.max(0, transcriptLines(m.entries, this.size().w).length - view), page, k)) return;
    else if (k === "p" && !m.back) await this.openSessionPane(m.id);
    else if (k === "s") await this.openSubAgents(m);
    else if ((k === "h" || k === "H") && m.back?.k === "pane") this.handoverPane(m, k === "h" ? 0 : 1);
    else if (k === "R" && canResume(m.back)) await this.resumeRead(m);
    else if (k === "y") await this.copySession(m);
    else if (k === "r") await this.runCode(m);
    else if (k === "t") await this.askJump(m);
    else if (k === "o") await this.older();
  }

  /** `t` in a transcript: the session's first and last message are read for the prompt, and a session without timestamps shows the server's refusal instead. */
  private async askJump(m: Extract<Mode, { k: "read" }>): Promise<void> {
    const r = await this.run(() => this.api.get<{ first: string; last: string }>(spanPath(m.id)));
    const jump = r && startJump(r);
    if (jump && this.mode === m) m.jump = jump;
  }

  /** A time typed in the transcript: Enter opens it from the first message at or after that time, a time not understood keeps the prompt. */
  private async readJump(m: Extract<Mode, { k: "read" }>, j: Jump, k: string): Promise<void> {
    const step = jumpKey(j, k);
    if (step === "back") return void (m.jump = undefined);
    if (step !== "go") return;
    const ms = whenOf(j.text, j.span);
    if (ms === null) return this.say(JUMP_BAD, true);
    const spot = await this.run(() => this.api.get<{ at: number }>(timePath(m.id, ms)));
    const r = spot && (await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(afterPath(m.id, spot.at))));
    if (!r || this.mode !== m) return;
    Object.assign(m, { entries: r.entries, cursor: r.cursor, from: 0, jump: undefined });
  }

  /** `r` in a transcript: the newest code block, then each older one on the next press, waits in the Console of the pane's project. */
  private async runCode(m: Extract<Mode, { k: "read" }>): Promise<void> {
    const b = blockAt(m.entries, m.codeAt ?? 0);
    if (!b) return this.say("No code block in the replies read here.");
    m.codeAt = b.next;
    await this.openConsole(b.code, m.back?.k === "pane" ? m.back.id : undefined);
    if (b.of > 1 && this.mode.k === "console") this.say(`Code block ${b.n} of ${b.of}, newest first: r in the transcript takes the next older one.`);
  }

  private async copySession(m: Extract<Mode, { k: "read" }>): Promise<void> {
    const r = await exportSession(this.api, m.id);
    if ("error" in r) return this.say(r.error, true);
    copyToClipboard(r.text);
    this.say(r.note);
  }

  private async openSubAgents(m: Extract<Mode, { k: "read" }>): Promise<void> {
    const r = await this.run(() => fetchSubAgents(this.api, m.id));
    if (!r || this.mode !== m) return;
    if (!r.children?.length) return this.say("This session spawned no sub-agents.");
    this.mode = { k: "subagents", id: m.id, title: m.title, back: m, ...startSubAgents(r.children) };
  }

  private async openVi(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const p = this.panes.find((x) => x.paneId === m.id);
    if (!this.paneAgent(m.id) || !p) return this.say("Only a pane running an agent has a reply to translate.", true);
    const r = await this.run(() => translateReply(this.api, p));
    if (!r || this.mode !== m) return;
    if ("error" in r) return this.say(r.error, true);
    this.mode = { k: "vi", title: m.title, back: m, ...r };
  }

  private viKey(m: Extract<Mode, { k: "vi" }>, k: string): void {
    const view = Math.max(1, this.size().h - 5);
    if (k === "q" || k === "esc" || k === "backspace") this.mode = m.back;
    else if (k === "y") (copyToClipboard(m.text), this.say("Copied the Vietnamese reply."));
    else scrollKey(m, Math.max(0, viLines(m.text, this.size().w).length - view), Math.max(3, view - 1), k);
  }

  private async openImages(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    if (!this.paneAgent(m.id)) return this.say("Only a pane running an agent has pictures.", true);
    const r = await this.run(() => fetchImages(this.api, m.id));
    if (!r || this.mode !== m) return;
    if ("note" in r) return this.say(r.note, true);
    this.mode = { k: "images", id: m.id, title: m.title, back: m, ...r };
  }

  private async imagesKey(m: Extract<Mode, { k: "images" }>, k: string): Promise<void> {
    const step = imageKey(m, k);
    if (step === null) return;
    if (step === "back") return void (this.mode = m.back);
    const path = await this.run(() => saveImage(this.api, step));
    if (!path) return;
    copyToClipboard(path);
    this.say(`Saved ${path} (path copied).`);
  }

  private async subAgentsKey(m: Extract<Mode, { k: "subagents" }>, k: string): Promise<void> {
    const step = subAgentKey(m, k);
    if (step === null) return;
    if (step === "back") return void (this.mode = m.back);
    const r = await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(`/api/sessions/${encodeURIComponent(step.id)}?limit=60`));
    if (r && this.mode === m) this.mode = { k: "read", id: step.id, title: step.agentName || step.title || step.id, entries: r.entries, cursor: r.cursor, from: Number.MAX_SAFE_INTEGER, back: m };
  }

  /** The tone row open under message box `m`, if any; the renderer paints it. */
  wordingFor(m: object): WordingPick | null {
    return this.wording?.owner === m ? this.wording.pick : null;
  }

  /** What sits under message box `m` while Ctrl-T or Ctrl-G has a row open there: its rows and key hint; null when neither is. */
  wordingRows(m: object, w: number): { rows: string[]; hint: string } | null {
    const pick = this.wordingFor(m);
    if (pick) return { rows: pickRows(), hint: pickHint(pick) };
    if (this.checked?.owner !== m) return null;
    const rows = checkRows(this.checked.issues, w);
    return { rows, hint: checkHint(rows.length) };
  }

  /** The projects a trailing @ in this box could be finished with, for the row under it. */
  atOffer(m: { typing?: string | null }): AtProject[] {
    return this.atProjects && m.typing ? atOffers(m.typing, this.atProjects) : [];
  }

  /** Tab at a trailing @ finishes it with the first project offered; any other Tab is the box's own. True when it was spent on that. */
  private atKey(m: { typing?: string | null; ed?: Edit }, k: string): boolean {
    if (k !== "tab" || (m.ed && m.ed.mode !== "insert") || !this.atProjects) return false;
    const done = atTab(m.typing ?? "", this.atProjects);
    if (done === null) return false;
    m.typing = done;
    m.ed = undefined;
    return true;
  }

  /** Ctrl-T in a message box opens the tone row; at the row a digit rewords the draft in that tone. True when the key was the row's. */
  private async wordingKey(m: { typing?: string | null; ed?: Edit }, k: string): Promise<boolean> {
    if (this.checked?.owner === m) return this.checkedKey(m, this.checked.issues, k), true;
    const pick = this.wordingFor(m);
    if (!pick) {
      if (k === CHECK_KEY) return await this.checkDraft(m), true;
      if (k !== WORDING_KEY) return false;
      const text = m.typing ?? "";
      if (!text.trim()) return this.say("Type a message first; Ctrl-T then rewords it.", true), true;
      const undo = this.worded?.box === m && this.worded.after === text ? this.worded.before : undefined;
      this.wording = { owner: m, pick: newPick(this.lastTone, undo) };
      return true;
    }
    const step = pickKey(pick, k);
    if (step === "stay") return true;
    this.wording = null;
    if (step === "cancel") return true;
    if (step === "undo") return (m.typing = pick.undo ?? m.typing), (m.ed = undefined), (this.worded = null), true;
    const before = m.typing ?? "";
    const after = await this.run(() => rewordText(this.api, before, step.tone));
    if (after === undefined) return true;
    if (m.typing !== before) return this.say("The message changed while it was being reworded: left as you typed it.", true), true;
    this.lastTone = step.tone;
    if (after === before) return this.say("Wording suggests no change."), true;
    this.worded = { box: m, before, after };
    m.typing = after;
    m.ed = undefined;
    return true;
  }

  /** Ctrl-G: the draft's issues, listed under the box. None, or a helper that is down, says so and leaves the draft alone. */
  private async checkDraft(m: { typing?: string | null }): Promise<void> {
    const text = m.typing ?? "";
    if (!text.trim()) return this.say("Type a message first; Ctrl-G then lists what is wrong with it.", true);
    const issues = await this.run(() => checkText(this.api, text));
    if (issues === undefined) return;
    if (m.typing !== text) return this.say("The message changed while it was being checked: left as you typed it.", true);
    const left = stillThere(issues, text);
    if (!left.length) return this.say("Wording finds no issues.");
    this.checked = { owner: m, issues: left };
  }

  /** One key at the issue rows: a digit puts that fix into the draft, Esc closes the rows. */
  private checkedKey(m: { typing?: string | null; ed?: Edit }, issues: WordingIssue[], k: string): void {
    const step = checkKey(Math.min(issues.length, CHECK_ROWS), k);
    if (step === "stay") return;
    if (step === "close") return void (this.checked = null);
    const fixed = applyIssue(m.typing ?? "", issues[step.apply]!);
    if (fixed === null) return void (this.checked = null);
    m.typing = fixed;
    m.ed = undefined;
    const rest = stillThere(issues.filter((_, n) => n !== step.apply), fixed);
    this.checked = rest.length ? { owner: m, issues: rest } : null;
  }

  /** One key in a message box, edited by line-edit.ts; a box a key ends is closed here and the step says how it ended. */
  private editBox(m: { typing?: string | null; ed?: Edit }, k: string): Step {
    const text = m.typing ?? "";
    const ed = (m.ed ??= newEdit(text, this.editReg, this.editMacros));
    const step = editKey(ed, text, k, { pasted: this.pasted });
    this.editReg = ed.reg;
    if (step.yanked) copyToClipboard(step.yanked);
    if (step.out) (m.typing = null), (m.ed = undefined);
    else m.typing = step.text;
    if (step.out || atPrefix(step.text) === null) this.atAsked = this.atProjects !== null; // a failed read is tried again at the next @, not at every key typed after it
    else if (!this.atAsked) {
      this.atAsked = true;
      void loadAtProjects(this.api).then((p) => ((this.atProjects = p), this.redraw()));
    }
    return step;
  }

  /** Typing in a pane's transcript sends to that pane, as typing on its screen does. */
  private async readTyping(m: Extract<Mode, { k: "read" }>, k: string): Promise<void> {
    if (await this.wordingKey(m, k)) return;
    if (this.atKey(m, k)) return;
    const step = this.editBox(m, k);
    const pane = m.back?.k === "pane" ? m.back.id : null;
    if (step.out === "send" && pane && step.text.trim() && (await this.run(() => this.api.post(`/api/panes/${pane}/send`, { text: step.text })))) this.say("Sent to the pane.");
  }

  /** Ctrl-O in a pane's message box: the next answer style, kept for that pane. */
  private setReplyMode(id: string): void {
    const mode = nextMode(this.replyModes.get(id));
    if (mode) this.replyModes.set(id, mode);
    else this.replyModes.delete(id);
    this.say(modeSaid(mode));
  }

  /** A line typed in a pane at a shell prompt is a command for it, as the phone's Run a command box; a refused one stays in the box. */
  private async runCommand(m: Extract<Mode, { k: "pane" }>, text: string): Promise<void> {
    const no = lineRefusal(text);
    if (no) return (m.typing = text), this.say(no, true);
    if (!(await this.run(async () => (await runLine(this.api, m.id, text), true)))) m.typing = text;
    else this.recentCommands = pushRecent(this.recentCommands, text);
  }

  /** Tab in a shell pane's command box: the line finished from the commands run here, then the host's zsh history. True when Tab was spent on that. */
  private async shellTab(m: Extract<Mode, { k: "pane" }>, k: string): Promise<boolean> {
    const line = m.typing ?? "";
    if (k !== "tab" || (m.ed && m.ed.mode !== "insert") || line.includes("\n") || !isShellPane(this.panes, m.id)) return false;
    const done = await finishCommand(line, this.recentCommands, async (l) => (await this.run(() => this.api.get<{ commands: string[] }>(historyPath(l))))?.commands ?? null);
    if (this.mode !== m || m.typing !== line) return true; // a key typed meanwhile wins over the answer
    m.typing = done.text;
    if (done.text !== line) m.ed = undefined;
    if (done.note) this.say(done.note, true);
    else this.redraw();
    return true;
  }

  /** ↑ and ↓ in a shell pane's command box: an earlier command from those run here, ↓ past the newest giving back what was typed. True when the key was spent on that. */
  private shellRecall(m: Extract<Mode, { k: "pane" }>, k: string): boolean {
    const line = m.typing ?? "";
    if ((k !== "up" && k !== "down") || (m.ed && m.ed.mode !== "insert") || line.includes("\n") || !isShellPane(this.panes, m.id)) return false;
    const step = recallStep(this.recentCommands, m.recall, line, k);
    if (!step) return true;
    m.typing = step.text;
    m.recall = step.recall;
    m.ed = undefined;
    return true;
  }

  /** An agent pane's message that opens like "tell raspberry to ..." goes to that pane instead, after a yes unless the server sends without asking. True when handled here; the draft stays unless it went through. */
  private async forward(m: Extract<Mode, { k: "pane" }>, text: string): Promise<boolean> {
    if (!this.paneAgent(m.id)) return false;
    const f = await this.run(() => forwardTell(this.api, text, m.id));
    if (f === null) return false;
    if (f && "say" in f) return this.say(f.say), true;
    m.typing = text;
    if (!f) return true; // the server could not say: the error is shown and the message waits
    const { ask, go } = f;
    const run = async () => {
      const said = await this.run(go);
      if (said !== undefined) (m.typing = null), this.say(said);
      await this.peek();
    };
    this.mode = { k: "confirm", text: ask, back: m, run };
    return true;
  }

  /** `b` in an open pane: its project as git sees it, the view the phone's Git chip opens. The state is read, not changed here. */
  private async openGit(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const r = await this.run(() => this.api.get<{ repo: GitRepo | null }>(`/api/panes/${encodeURIComponent(m.id)}/git`));
    if (r && this.mode === m) this.mode = { k: "git", id: m.id, title: m.title, repo: r.repo, sel: 0, from: 0, back: m };
  }

  /** The Git screen: ↑↓ choose a changed file and Enter shows its diff; `r` reads it again, `q` goes back to the pane, which shows what the agent did meanwhile. */
  private async gitKey(m: Extract<Mode, { k: "git" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5 - (m.filtering || m.filter ? 1 : 0));
    const page = Math.max(3, view - 1);
    const picks = this.gitPicks(m);
    if (m.msg !== undefined) return this.commitMessageKey(m, k);
    if (m.filtering) {
      if (k === "esc") {
        m.filter = "";
        m.filtering = false;
        m.sel = 0;
        m.from = 0;
      } else if (k === "enter") {
        m.filtering = false;
      } else if (k === "backspace") {
        if (!m.filter) m.filtering = false;
        else {
          m.filter = [...m.filter].slice(0, -1).join("");
          m.sel = 0;
          m.from = 0;
        }
      } else if ([...k].length === 1) {
        m.filter = (m.filter ?? "") + k;
        m.sel = 0;
        m.from = 0;
      }
      return;
    }
    if (k === "esc" && m.filter) {
      m.filter = "";
      m.sel = 0;
      m.from = 0;
      return;
    }
    if (k === "q" || k === "esc" || k === "backspace") {
      this.mode = m.back;
      if (this.mode.k === "pane") await this.peek();
    } else if (k === "/") {
      if (m.repo?.files.length) m.filtering = true;
    } else if (k === "r") await this.readGit(m);
    else if (k === "s" && picks[m.sel]) await this.moveGit(m, moveFile(picks[m.sel]!));
    else if (moveAll(k) && m.repo?.files.length) await this.moveGit(m, moveAll(k)!);
    else if (syncFor(k, m.repo)) await this.syncGit(m, syncFor(k, m.repo)!);
    else if (k === "c") {
      if (stagedCount(m.repo)) m.msg = "";
      else this.say("Nothing is staged: s stages the chosen file, a stages everything.", true);
    } else if (k === "l") {
      const r = await this.run(() => this.api.get<{ commits: GitCommit[]; more: boolean }>(logPath(m.id, 0)));
      if (r && this.mode === m) this.mode = { k: "gitlog", id: m.id, title: m.title, ...startLog(r.commits, r.more), back: m };
    } else if (k === "d") {
      const r = await this.run(() => this.api.get<{ docs: string[] }>(docsPath(m.id)));
      if (r && this.mode === m) this.mode = { k: "docs", id: m.id, title: m.title, ...startDocs(r.docs), doc: null, back: m };
    } else if (k === "B") {
      const r = await this.run(() => this.api.get<{ branches: GitBranch[] }>(branchesPath(m.id)));
      if (r && this.mode === m) this.mode = { k: "branches", id: m.id, title: m.title, ...startBranches(r.branches), back: m };
    } else if (k === "enter" && picks[m.sel]) await this.openDiff(m, picks[m.sel]!);
    else {
      const to = picks.length ? moveGitSel(m.sel, picks.length, k, page) : null;
      if (to === null) scrollKey(m, Math.max(0, this.gitText(m).length - view), page, k);
      else {
        m.sel = to;
        m.from = followLine(picks[to]!.line, picks[0]!.line, m.from >= 1e9 ? (m.at ?? 0) : m.from, view);
      }
    }
  }

  /** The Git screen read again; the cursor stays on its row number, or the last one when the list shrank, and stays in view. */
  private async readGit(m: Extract<Mode, { k: "git" }>): Promise<boolean> {
    const r = await this.run(() => this.api.get<{ repo: GitRepo | null }>(`/api/panes/${encodeURIComponent(m.id)}/git`));
    if (!r) return false;
    m.repo = r.repo;
    const picks = this.gitPicks(m);
    m.sel = Math.min(m.sel, Math.max(0, picks.length - 1));
    if (picks[m.sel]) m.from = followLine(picks[m.sel]!.line, picks[0]!.line, m.from >= 1e9 ? (m.at ?? 0) : m.from, Math.max(1, this.size().h - 5));
    return true;
  }

  /** `s`, `a` and `u`: move files between Staged and the rest, then read the screen again so it shows what git now says. */
  private async moveGit(m: Extract<Mode, { k: "git" }>, move: GitMove): Promise<void> {
    if (!(await this.run(() => this.api.post(gitActionPath(m.id), move.body)))) return;
    if (await this.readGit(m)) this.say(move.said);
  }

  /** `p`, `P` and `f`: pull, push or fetch, after a yes where it changes files or publishes; the screen is read again and says what git did. */
  private async syncGit(m: Extract<Mode, { k: "git" }>, sync: GitSync): Promise<void> {
    const go = async () => {
      this.say(sync.body.action === "fetch" ? "Fetching…" : sync.body.action === "pull" ? "Pulling…" : "Pushing…");
      const done = await this.run(() => this.api.post<{ message?: string }>(gitActionPath(m.id), sync.body));
      if (done && (await this.readGit(m))) this.say(done.message ?? "Done.");
    };
    if (sync.ask) this.mode = { k: "confirm", text: sync.ask, back: m, run: go };
    else await go();
  }

  /** The commit message being typed: Enter commits what is staged with it, Esc keeps the screen as it was. */
  private async commitMessageKey(m: Extract<Mode, { k: "git" }>, k: string): Promise<void> {
    if (k === "tab") {
      const line = m.msg ?? "";
      const r = await this.run(() => this.api.get<{ subjects: string[] }>(subjectPath(m.id, line)));
      if (!r || this.mode !== m || m.msg !== line) return; // a key typed meanwhile wins over the answer
      const done = finishSubject(line, r);
      m.msg = done.text;
      if (done.note) this.say(done.note, true);
      else this.redraw();
      return;
    }
    const { text, step } = messageKey(m.msg ?? "", k);
    m.msg = text;
    if (step === "cancel") m.msg = undefined;
    else if (step === "send") {
      const done = await this.run(() => this.api.post<{ commit?: string }>(gitActionPath(m.id), { action: "commit", message: text }));
      if (!done) return;
      m.msg = undefined;
      await this.readGit(m);
      this.say(`Committed ${done.commit ?? ""}`.trim() + ".");
    }
  }

  /** Enter on a file of the Git screen: its diff, read from the route the phone's file row reads. */
  private async openDiff(m: Extract<Mode, { k: "git" }>, p: GitPick): Promise<void> {
    const r = await this.run(() => this.api.get<{ diff: string; truncated: boolean }>(diffPath(m.id, p)));
    if (r && this.mode === m) this.mode = { k: "diff", id: m.id, title: m.title, path: p.path, staged: p.staged, diff: r.diff, truncated: r.truncated, from: 0, back: m };
  }

  /** The commit log: ↑↓ choose, Enter opens a commit, `o` reads the next older page, `r` the newest page again, `q` back to the Git screen. */
  private async gitLogKey(m: Extract<Mode, { k: "gitlog" }>, k: string): Promise<void> {
    const before = m.filter;
    const step = logKey(m, k, Math.max(1, Math.floor((this.size().h - 5) / 2)));
    if (step === "back") return void (this.mode = m.back);
    if (step === "open") {
      const c = m.commits[m.sel]!;
      const r = await this.run(() => this.api.get<{ commit: GitCommitDetail }>(commitPath(m.id, c.hash)));
      if (r && this.mode === m) this.mode = { k: "commit", id: m.id, title: m.title, commit: r.commit, sel: 0, from: 0, back: m };
    } else if (step === "older") {
      const r = await this.run(() => this.api.get<{ commits: GitCommit[]; more: boolean }>(logPath(m.id, m.commits.length, m.filter)));
      if (r) Object.assign(m, { commits: [...m.commits, ...r.commits], more: r.more });
    } else if (step === "reload" || step === "search") {
      const r = await this.run(() => this.api.get<{ commits: GitCommit[]; more: boolean }>(logPath(m.id, 0, m.filter)));
      if (!r) m.filter = before;
      else Object.assign(m, { commits: r.commits, more: r.more, sel: step === "search" ? 0 : Math.min(m.sel, Math.max(0, r.commits.length - 1)) });
    }
  }

  /** One commit: ↑↓ choose a changed file and Enter shows what the commit did to it; `q` back to the log. */
  private async commitKey(m: Extract<Mode, { k: "commit" }>, k: string): Promise<void> {
    if (k === "q" || k === "esc" || k === "backspace") return void (this.mode = m.back);
    const view = Math.max(1, this.size().h - 5);
    const page = Math.max(3, view - 1);
    const { lines, picks } = this.commitText(m);
    const file = m.commit.files[m.sel];
    if (k === "enter" && file) {
      const r = await this.run(() => this.api.get<{ diff: string; truncated: boolean }>(commitPath(m.id, m.commit.hash, file.path)));
      if (r && this.mode === m) this.mode = { k: "diff", id: m.id, title: m.title, path: file.path, staged: false, commit: m.commit.hash, diff: r.diff, truncated: r.truncated, from: 0, back: m };
      return;
    }
    const to = picks.length ? moveGitSel(m.sel, picks.length, k, page) : null;
    if (to === null) scrollKey(m, Math.max(0, lines.length - view), page, k);
    else {
      m.sel = to;
      m.from = followLine(picks[to]!, picks[0]!, m.from >= 1e9 ? (m.at ?? 0) : m.from, view);
    }
  }

  commitText(m: Extract<Mode, { k: "commit" }>): { lines: string[]; picks: number[] } {
    return commitRows(m.commit, this.size().w);
  }

  /** Enter on a gate: its form at once; a "commit and push?" question then reads where the routine's project stands, the files the answer would commit. */
  private async openGate(g: GateItem): Promise<void> {
    const form = openForm(g);
    this.mode = { k: "gate", form };
    if (!isApproveGate(g) || !routineProject(this.known.find((r) => r.name === g.routine))) return;
    const r = await this.run(() => this.api.get<{ git: GateGit | null }>(gateGitPath(g.routine)));
    if (r) form.git = r.git;
  }

  /** A digit on a gate with a file list: that file's change, in the screen the Git screen's files open. */
  private async openGateDiff(m: Extract<Mode, { k: "gate" }>, k: string): Promise<void> {
    const path = gateFileAt(m.form.git, k);
    if (!path) return;
    const routine = m.form.gate.routine;
    const r = await this.run(() => this.api.get<{ diff: string; truncated: boolean }>(gateDiffPath(routine, path)));
    if (r && this.mode === m) this.mode = { k: "diff", id: "", title: m.form.gate.title, path, staged: false, diff: r.diff, truncated: r.truncated, from: 0, routine, back: m };
  }

  /** A file's diff: scrolling, `r` reading it again after the agent edits, `q` back to the file list. */
  private async diffKey(m: Extract<Mode, { k: "diff" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5);
    if (k === "q" || k === "esc" || k === "backspace") this.mode = m.back;
    else if (k === "r") {
      const path = m.routine ? gateDiffPath(m.routine, m.path) : m.commit ? commitPath(m.id, m.commit, m.path) : diffPath(m.id, { line: 0, path: m.path, staged: m.staged });
      const r = await this.run(() => this.api.get<{ diff: string; truncated: boolean }>(path));
      if (r) Object.assign(m, { diff: r.diff, truncated: r.truncated });
    } else scrollKey(m, Math.max(0, this.diffText(m).length - view), Math.max(3, view - 1), k);
  }

  /** The project's Markdown files: ↑↓ choose, Enter reads one as formatted text, `r` reads the list (or the file) again, `q` goes back a level. */
  private async docsKey(m: Extract<Mode, { k: "docs" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5);
    const page = Math.max(3, view - 1);
    const back = k === "q" || k === "esc" || k === "backspace";
    const open = async (path: string, keep?: DocsState["doc"]) => {
      const r = await this.run(() => this.api.get<{ text: string; truncated: boolean }>(docPath(m.id, path)));
      if (r && this.mode === m) m.doc = { path, text: r.text, truncated: r.truncated, from: keep?.from ?? 0, at: keep?.at };
    };
    if (m.doc) {
      if (back) m.doc = null;
      else if (k === "r") await open(m.doc.path, m.doc);
      else scrollKey(m.doc, Math.max(0, docLines(m.doc, this.size().w).length - view), page, k);
      return;
    }
    if (back) return void (this.mode = m.back);
    if (k === "r") {
      const r = await this.run(() => this.api.get<{ docs: string[] }>(docsPath(m.id)));
      if (r && this.mode === m) Object.assign(m, startDocs(r.docs, m));
    } else if (k === "enter" && m.docs[m.sel]) await open(m.docs[m.sel]!);
    else m.sel = moveGitSel(m.sel, m.docs.length, k, page) ?? m.sel;
  }

  /** The local branches: Enter switches to the chosen one after a yes, `n` types a new branch's name; either way the Git screen is read again. */
  private async branchesKey(m: Extract<Mode, { k: "branches" }>, k: string): Promise<void> {
    const step = branchesKey(m, k, Math.max(3, this.size().h - 6));
    const act = async (action: "switch" | "create", branch: string, said: string) => {
      const sent = await this.run(() => this.api.post(gitActionPath(m.id), { action, branch }));
      if (!sent) return;
      const r = await this.run(() => this.api.get<{ repo: GitRepo | null }>(gitActionPath(m.id)));
      if (r) m.back.repo = r.repo;
      this.mode = m.back;
      this.say(said);
    };
    if (step === "back") return void (this.mode = m.back);
    if (step === "cancel") m.name = null;
    else if (step === "reload") {
      const r = await this.run(() => this.api.get<{ branches: GitBranch[] }>(branchesPath(m.id)));
      if (r) Object.assign(m, startBranches(r.branches, m.branches, m.sel));
    } else if (step === "create") {
      if (m.name === null) m.name = "";
      else await act("create", m.name.trim(), `Created ${m.name.trim()} and switched to it.`);
    } else if (step === "switch") {
      const b = m.branches[m.sel]!;
      this.mode = { k: "confirm", text: switchQuestion(b.name), back: m, run: () => act("switch", b.name, `Switched to ${b.name}.`) };
    }
  }

  gitText(m: Extract<Mode, { k: "git" }>): string[] {
    return gitRows(m.repo, this.size().w, m.filter ?? "").lines;
  }

  gitPicks(m: Extract<Mode, { k: "git" }>): GitPick[] {
    return gitRows(m.repo, this.size().w, m.filter ?? "").picks;
  }

  diffText(m: Extract<Mode, { k: "diff" }>): string[] {
    return diffLines(m, this.size().w);
  }

  /** `f` in an open pane: its project's files, the view the phone's Explorer chip opens. Read-only. */
  private async openExplorer(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const r = await this.readExplorer(m.id, "");
    if (r && this.mode === m) {
      const state: ExplorerState = { id: m.id, title: m.title, root: r.dir.root, rootName: r.dir.rootName, path: r.dir.path, entries: r.dir.entries, truncated: r.dir.truncated, changed: r.changed, sel: 0, filter: "", filtering: false, file: null };
      state.sel = firstEntryRow(explorerRows(state));
      this.mode = { k: "explorer", ...state, back: m };
    }
  }

  /** One folder and the project's changed paths; `changed` is only marks, so a failed read leaves the list unmarked. */
  private async readExplorer(id: string, path: string): Promise<{ dir: ExplorerDir; changed: string[] } | undefined> {
    const base = `/api/panes/${encodeURIComponent(id)}/explorer`;
    const dir = await this.run(() => this.api.get<ExplorerDir>(`${base}${path ? `?path=${encodeURIComponent(path)}` : ""}`));
    if (!dir) return undefined;
    let changed: string[] = [];
    try {
      changed = (await this.api.get<{ paths: string[] }>(`${base}/changed`)).paths;
    } catch {
      // No marks.
    }
    return { dir, changed };
  }

  private async explorerDir(m: Extract<Mode, { k: "explorer" }>, path: string): Promise<void> {
    const r = await this.readExplorer(m.id, path);
    if (!r || this.mode !== m) return;
    m.root = r.dir.root;
    m.rootName = r.dir.rootName;
    m.path = r.dir.path;
    m.entries = r.dir.entries;
    m.truncated = r.dir.truncated;
    m.changed = r.changed;
    m.filter = "";
    m.filtering = false;
    m.sel = firstEntryRow(explorerRows(m));
  }

  private async reloadExplorer(m: Extract<Mode, { k: "explorer" }>): Promise<void> {
    const r = await this.readExplorer(m.id, m.path);
    if (!r || this.mode !== m) return;
    m.root = r.dir.root;
    m.rootName = r.dir.rootName;
    m.entries = r.dir.entries;
    m.truncated = r.dir.truncated;
    m.changed = r.changed;
    m.sel = Math.min(m.sel, Math.max(0, explorerRows(m).length - 1));
  }

  private async openExplorerFile(m: Extract<Mode, { k: "explorer" }>, path: string, tail: boolean): Promise<void> {
    const r = await this.run(() => this.api.get<ExplorerFile>(`/api/panes/${encodeURIComponent(m.id)}/explorer/file?path=${encodeURIComponent(path)}${tail ? "&tail=1" : ""}`));
    if (r && this.mode === m) m.file = { ...r, tail, from: tail ? Number.MAX_SAFE_INTEGER : 0 };
  }

  private async openExplorerRow(m: Extract<Mode, { k: "explorer" }>): Promise<void> {
    const row = explorerRows(m)[m.sel];
    if (!row) return;
    if (row.up) return this.explorerDir(m, parentDirPath(m.path) ?? "");
    if (row.entry.kind === "dir") return this.explorerDir(m, row.entry.path);
    await this.openExplorerFile(m, row.entry.path, false);
  }

  /** Explorer: choose a row, Enter opens a folder or file, `/` filters the folder, `u` goes up, `r` reads again, `q` back. */
  private async explorerKey(m: Extract<Mode, { k: "explorer" }>, k: string): Promise<void> {
    if (m.file) {
      const f = m.file;
      const view = Math.max(1, this.size().h - 5);
      const page = Math.max(3, view - 1);
      if (k === "q" || k === "esc" || k === "backspace") m.file = null;
      else if (k === "r") await this.openExplorerFile(m, f.path, f.tail);
      else if (k === "t") await this.openExplorerFile(m, f.path, !f.tail);
      else if (k === "y" || k === "L") await this.copyExplorer(m, k === "L");
      else scrollKey(f, Math.max(0, explorerFileLines(f, this.size().w).length - view), page, k);
      return;
    }
    if (m.newest) return this.newestListKey(m, m.newest, k);
    if (m.find) return this.findListKey(m, m.find, k);
    if (m.changedList) return this.changedListKey(m, m.changedList, k);
    const rows = explorerRows(m);
    if (m.filtering) {
      if (k === "esc") {
        m.filter = "";
        m.filtering = false;
        m.sel = firstEntryRow(explorerRows(m));
      } else if (k === "enter") {
        m.filtering = false;
        await this.openExplorerRow(m);
      } else if (k === "backspace") {
        if (!m.filter) m.filtering = false;
        else {
          m.filter = [...m.filter].slice(0, -1).join("");
          m.sel = firstEntryRow(explorerRows(m));
        }
      } else if ([...k].length === 1) {
        m.filter += k;
        m.sel = firstEntryRow(explorerRows(m));
      }
      return;
    }
    if (k === "esc" && m.filter) {
      m.filter = "";
      m.sel = firstEntryRow(explorerRows(m));
      return;
    }
    if (k === "q" || k === "esc" || k === "backspace") {
      this.mode = m.back;
      if (this.mode.k === "pane") await this.peek();
    } else if (k === "up" || k === "k") m.sel = Math.max(0, m.sel - 1);
    else if (k === "down" || k === "j") m.sel = Math.min(Math.max(0, rows.length - 1), m.sel + 1);
    else if (k === "g") m.sel = 0;
    else if (k === "G") m.sel = Math.max(0, rows.length - 1);
    else if (k === "/") m.filtering = true;
    else if (k === "enter") await this.openExplorerRow(m);
    else if (k === "u" || k === "left") {
      const up = parentDirPath(m.path);
      if (up !== null) await this.explorerDir(m, up);
    } else if (k === "r") await this.reloadExplorer(m);
    else if (k === "c" && m.changed.length > 0) m.changedList = startChanged(m.changed);
    else if (k === "o") {
      m.order = nextExplorerOrder(m.order);
      m.sel = firstEntryRow(explorerRows(m));
    }
    else if (k === "n") await this.readNewestList(m, { files: [], truncated: false, q: "", word: null, sel: 0 });
    else if (k === "s") m.find = startFind();
    else if (k === "y" || k === "L") await this.copyExplorer(m, k === "L");
  }

  private async changedListKey(m: Extract<Mode, { k: "explorer" }>, s: ChangedState, k: string): Promise<void> {
    const act = changedKey(s, k);
    if (act === "close") m.changedList = null;
    else if (act === "read") {
      const paths = await this.run(() => readChanged(this.api, m.id));
      if (!paths || this.mode !== m) return;
      m.changed = paths;
      s.paths = paths;
      s.sel = Math.min(s.sel, Math.max(0, changedRows(paths).rows.length - 1));
    } else if (act === "open") {
      const row = changedRows(s.paths).rows[s.sel];
      if (!row) return;
      if (row.kind === "dir") {
        m.changedList = null;
        await this.explorerDir(m, row.path);
      } else await this.openExplorerFile(m, row.path, false);
    }
  }

  /** Reads the newest files for the list's own words; a failed read leaves the list as it was, or closed if it was never shown. */
  private async readNewestList(m: Extract<Mode, { k: "explorer" }>, s: NonNullable<ExplorerState["newest"]>): Promise<void> {
    const r = await this.run(() => readNewest(this.api, m.id, s.q));
    if (!r || this.mode !== m) return;
    s.files = r.files;
    s.truncated = r.truncated;
    s.sel = 0;
    m.newest = s;
  }

  private async newestListKey(m: Extract<Mode, { k: "explorer" }>, s: NonNullable<ExplorerState["newest"]>, k: string): Promise<void> {
    const act = newestKey(s, k);
    if (act === "close") m.newest = null;
    else if (act === "read") await this.readNewestList(m, s);
    else if (act === "open") await this.openExplorerFile(m, s.files[s.sel]!.path, false);
  }

  private async findListKey(m: Extract<Mode, { k: "explorer" }>, s: FindState, k: string): Promise<void> {
    const act = newestKey(s, k);
    if (act === "close") m.find = null;
    else if (act === "read") {
      if ([...s.q].length < FIND_MIN_CHARS) return this.say(`Type at least ${FIND_MIN_CHARS} letters to search the project.`, true);
      const r = await this.run(() => readFind(this.api, m.id, s.q));
      if (!r || this.mode !== m) return;
      s.files = r.files;
      s.truncated = r.truncated;
      s.sel = 0;
    } else if (act === "open") {
      const hit = s.files[s.sel]!;
      if (hit.kind === "file") return this.openExplorerFile(m, hit.path, false);
      await this.explorerDir(m, hit.path);
      if (this.mode === m && m.path === hit.path) m.find = null;
    }
  }

  private async copyExplorer(m: Extract<Mode, { k: "explorer" }>, link: boolean): Promise<void> {
    const note = await this.run(() => copyExplorerTarget(this.api, m, link, copyToClipboard));
    if (note) this.say(note.text, note.bad);
  }

  /** `T` in an agent pane: its conversation as a transcript, the view the phone opens a pane on. `q` goes back to the screen. */
  private async openTranscript(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const s = await paneSession(this.api, m.id);
    if ("note" in s) return this.say(s.note, true);
    const r = await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(`/api/sessions/${encodeURIComponent(s.id)}?limit=60`));
    if (r && this.mode === m) this.mode = { k: "read", id: s.id, title: `${m.title} · transcript`, entries: r.entries, cursor: r.cursor, from: Number.MAX_SAFE_INTEGER, back: m };
  }

  /** `n` on Inbox: a new routine from words (routine-new.ts); the draft opens as a routine file that `w` creates. */
  private async newRoutine(): Promise<void> {
    const edit = this.edit;
    if (!edit) return this.say("There is no editor here.", true);
    const r = await this.run(() => draftNewRoutine(this.api, (text) => edit(text, "new-routine.md"), (text) => this.say(text)));
    if (!r) return;
    if ("state" in r) this.mode = { k: "routineFile", ...r.state };
    this.say(r.text, r.bad);
  }

  /** A routine's file: scroll, `e` edits it in the person's editor, `d` has it rewritten from words, `w` saves (the server checks again), `q` leaves, `Q` leaves with unsaved edits. A new routine's draft: `w` creates it. */
  private async routineFileKey(m: Extract<Mode, { k: "routineFile" }>, k: string): Promise<void> {
    const flow: Mode = this.known.some((r) => r.name === m.routine) ? { k: "flow", routine: m.routine, from: 0 } : { k: "list" };
    if (k === "q" || k === "esc") {
      if (routineFileEdited(m)) this.say(m.create ? "Not created yet: w creates it, Q leaves without it." : "Unsaved edits: w saves them, Q leaves without them.", true);
      else this.mode = flow;
    } else if (k === "Q") this.mode = flow;
    else if (k === "e") {
      const edit = this.edit;
      if (!edit) return this.say("There is no editor here.", true);
      const r = await this.run(() => editRoutineFile(this.api, m, (text) => edit(text, `${m.routine}.yml`)));
      if (r) this.say(r.text, r.bad);
    } else if (k === "d") {
      const edit = this.edit;
      if (!edit) return this.say("There is no editor here.", true);
      const r = await this.run(() => draftRoutineChange(this.api, m, (text) => edit(text, `${m.routine}-change.md`), (text) => this.say(text)));
      if (r) this.say(r.text, r.bad);
    } else if (k === "w") {
      if (m.create) {
        const made = await this.run(() => createRoutineFile(this.api, m));
        if (made) this.say(made.text, made.bad);
        return void (made && (await this.poll()));
      }
      if (!routineFileEdited(m)) return this.say("Nothing to save.", true);
      if (await this.run(() => this.api.put("/api/routine-file", { file: m.file, yaml: m.yaml }))) (m.saved = m.yaml), this.say("Saved.");
    } else scrollKey(m, Math.max(0, routineFileLines(m, this.size().w).length - Math.max(1, this.size().h - 5)), Math.max(3, this.size().h - 6), k);
  }

  /** A routine's options: a key steps the chosen one through its choices and sends it at once; a refusal leaves the value as it was. */
  private async optionsKey(m: Extract<Mode, { k: "options" }>, k: string): Promise<void> {
    const options = this.known.find((r) => r.name === m.routine)?.options ?? [];
    const step = optionsKey(m, options, k);
    if (step === "back") return void (this.mode = { k: "flow", routine: m.routine, from: 0 });
    if (!step) return;
    if (!(await this.run(() => this.api.post(`/api/routines/${encodeURIComponent(m.routine)}/option`, step)))) return;
    const o = options.find((x) => x.key === step.key);
    if (o) o.value = step.value;
    this.say(`${o?.label ?? step.key} is ${step.value} for ${m.routine}'s next step.`);
    await this.poll();
  }

  /** A routine's plan as a flow: ↑↓ PgUp/PgDn scroll, g/G top/bottom, h history, o output, p pane, v file, O options, Esc back. */
  private async flowKey(m: Extract<Mode, { k: "flow" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5);
    if (k === "q" || k === "esc") this.mode = { k: "list" };
    else if (k === "h") await this.openHistory(m.routine);
    else if (k === "v") {
      const file = this.known.find((r) => r.name === m.routine)?.file;
      if (!file) return this.say("This routine has no file listed.", true);
      const res = await this.run(() => this.api.get<{ yaml: string }>(routineFilePath(file)));
      if (res && this.mode === m) this.mode = { k: "routineFile", routine: m.routine, file, yaml: res.yaml, saved: res.yaml, from: 0 };
    } else if (k === "O") this.mode = { k: "options", routine: m.routine, sel: 0 };
    else if (k === "o") {
      const run = this.runs.find((r) => r.routine === m.routine);
      if (run) await this.openOutput(m.routine, run.key, m);
      else this.say("No run recorded for this routine.", true);
    } else if (k === "p") {
      const run = this.runs.find((r) => r.routine === m.routine);
      if (run) await this.openRunPane(m.routine, run.key);
      else this.say("No run recorded for this routine.", true);
    } else scrollKey(m, Math.max(0, this.flowText(m.routine).length - view), Math.max(3, view - 1), k);
  }

  private async openHistory(routine: string): Promise<void> {
    const res = await this.run(() => this.api.get<{ runs: RoutineHistoryRun[] }>(`/api/routines/${encodeURIComponent(routine)}/runs`));
    if (res) this.mode = { k: "history", routine, runs: res.runs, sel: 0 };
  }

  private async openOutput(routine: string, runKey: string, back?: Mode): Promise<void> {
    const res = await this.run(() => this.api.get<{ steps: StepOutput[] }>(`/api/routines/${encodeURIComponent(routine)}/output?key=${encodeURIComponent(runKey)}`));
    if (res) this.mode = { k: "output", routine, runKey, steps: res.steps, md: true, from: 0, back };
  }

  private async openRunPane(routine: string, runKey: string): Promise<void> {
    const res = await this.run(() => this.api.get<{ sessions: RunSession[] }>(`/api/routines/${encodeURIComponent(routine)}/sessions?key=${encodeURIComponent(runKey)}`));
    if (!res) return;
    const found = findRunPane(res.sessions, this.openSessions, this.panes);
    if (!found) return this.say("No open pane for this routine run.", true);
    this.mode = { k: "pane", id: found.paneId, title: found.title, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    await this.peek();
  }

  private async historyKey(m: Extract<Mode, { k: "history" }>, k: string): Promise<void> {
    if (k === "q" || k === "esc") {
      this.mode = { k: "list" };
      return;
    }
    if (k === "up" || k === "k") m.sel = Math.max(0, m.sel - 1);
    else if (k === "down" || k === "j") m.sel = Math.min(Math.max(0, m.runs.length - 1), m.sel + 1);
    else if (k === "f") this.mode = { k: "flow", routine: m.routine, from: 0 };
    else {
      const r = m.runs[m.sel];
      if (!r) return;
      if (k === "enter" || k === "o") await this.openOutput(m.routine, r.key, m);
      else if (k === "p") await this.openRunPane(m.routine, r.key);
    }
  }

  private async outputKey(m: Extract<Mode, { k: "output" }>, k: string): Promise<void> {
    const view = Math.max(1, this.size().h - 5);
    if (k === "q" || k === "esc") this.mode = m.back ?? { k: "list" };
    else if (k === "m") m.md = !m.md;
    else if (k === "p") await this.openRunPane(m.routine, m.runKey);
    else if (k === "f") this.mode = { k: "flow", routine: m.routine, from: 0 };
    else scrollKey(m, Math.max(0, this.outputText(m).length - view), Math.max(3, view - 1), k);
  }

  historyText(m: Extract<Mode, { k: "history" }>): string[] {
    return historyLines(m.routine, m.runs, m.sel, this.size().w);
  }

  outputText(m: Extract<Mode, { k: "output" }>): string[] {
    return outputLines(m.routine, m.runKey, m.steps, m.md, this.size().w);
  }

  flowText(routine: string): string[] {
    return flowLines(routine, this.known.find((r) => r.name === routine)?.plan, this.runs.find((r) => r.routine === routine), this.size().w);
  }

  private async openSessionPane(sessionId: string): Promise<void> {
    const open = this.openSessions.get(sessionId);
    if (!open) return this.say("That session is not open in a pane.", true);
    const pane = this.panes.find((p) => p.paneId === open.paneId);
    const title = pane ? (pane.name ?? pane.cwd.split("/").pop() ?? pane.paneId) : open.label;
    this.mode = { k: "pane", id: open.paneId, title, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    await this.peek();
  }

  /** The suggestion of the pane selected on the Panes list, if it has one. */
  selectedOffer(): string | null {
    const p = this.selectedPane();
    return p ? paneSuggestion(p) : null;
  }

  /** `s` on the Panes list: send the selected pane's suggested message without opening it. */
  private async sendOffer(): Promise<void> {
    const p = this.selectedPane();
    const offer = p ? paneSuggestion(p) : null;
    if (!p || !offer) return this.say("This pane has no suggested message.", true);
    const note = await this.run(() => sendSuggestion(this.api, p.paneId, offer));
    if (note) this.say(note);
    await this.poll();
  }

  /** `S` on the Panes list: move to the next pane with a suggested message, so `s` and `S` clear them one after another. */
  private jumpToOffer(): void {
    const at = nextOffer(this.listed(), this.sel.panes);
    if (at < 0) return this.say("No pane has a suggested message.", true);
    this.sel.panes = at;
  }

  /** `u` on the Panes list: move to the next agent pane that needs you, so Enter answers it without walking the rows between. */
  private jumpToWaiting(): void {
    const at = nextWaiting(this.listed(), this.sel.panes);
    if (at < 0) return this.say("No pane needs you.", true);
    this.sel.panes = at;
  }

  /** `S` in an open pane: the next pane with a suggested message opens at once, as the phone's *Next after send* does, instead of Esc, `S`, Enter. */
  private async openNextOffer(fromId: string): Promise<void> {
    const listed = this.listed();
    const at = nextOffer(listed, listed.findIndex((p) => p.paneId === fromId));
    const next = listed[at];
    if (!next || next.paneId === fromId) return this.say("No other pane has a suggested message.", true);
    this.sel.panes = at;
    await this.openPane(next);
  }

  /** After a message went through or a prompt was answered in pane `m`: leave as `B` chose. True when the pane was left, so the caller skips reading it again. */
  private async leaveAfterSend(m: Extract<Mode, { k: "pane" }>): Promise<boolean> {
    const listed = this.listed();
    const to = this.mode === m ? afterSendTarget(this.afterSend, listed.map((p) => p.paneId), m.id) : null;
    if (!to) return false;
    if (to === "list") return (this.mode = { k: "list" }), true;
    const at = listed.findIndex((p) => p.paneId === to.pane);
    this.sel.panes = at;
    await this.openPane(listed[at]!);
    return true;
  }

  /** `]` and `[` in an open pane: the next or previous pane of the list opens at once, wrapping, with the cursor moved to it. */
  private async openStepPane(fromId: string, dir: 1 | -1): Promise<void> {
    const listed = this.listed();
    const at = stepPane(listed, fromId, dir);
    if (at < 0) return this.say("No other pane is listed.", true);
    this.sel.panes = at;
    await this.openPane(listed[at]!);
  }

  /** Another agent pane that waits on you while `id` is open: the banner under the title and what `o` does. */
  waitingElsewhere(id: string): OtherWaiting | null {
    return otherWaiting(this.panes, id);
  }

  /** `o` in an open pane: the one pane that waits opens (the list's cursor follows when it is listed), several land on the Panes list. */
  private async openWaiting(fromId: string): Promise<void> {
    const n = this.waitingElsewhere(fromId);
    if (!n) return this.say("No other pane needs you.", true);
    const target = n.id ? this.panes.find((p) => p.paneId === n.id) : undefined;
    if (!target) return void ((this.tab = "panes"), (this.mode = { k: "list" }));
    const at = this.listed().findIndex((p) => p.paneId === target.paneId);
    if (at >= 0) this.sel.panes = at;
    await this.openPane(target);
  }

  /** Whether the list holds a pane besides this one, which is when the hint offers `[` and `]`. */
  otherPane(id: string): boolean {
    return stepPane(this.listed(), id, 1) >= 0;
  }

  /** Whether any listed pane waits on you, which is when the hint offers `u`. */
  anyWaiting(): boolean {
    return this.listed().some(isWaiting);
  }

  /** Whether any listed pane has a suggestion, which is when the hint offers `S`. */
  anyOffer(): boolean {
    return this.listed().some((p) => paneSuggestion(p));
  }

  /** Whether a pane other than this one has a suggestion, which is when an open pane's hint offers `S`. */
  otherOffer(id: string): boolean {
    return this.listed().some((p) => p.paneId !== id && paneSuggestion(p));
  }

  /** What the agent in a pane suggests as its next message, if anything: an open pane offers it and `s` sends it. */
  suggestedFor(id: string): string | null {
    return paneSuggestion(this.panes.find((p) => p.paneId === id));
  }

  private openRoute(): void {
    const box: Extract<Mode, { k: "route" }> = { k: "route", back: this.mode, ...startRoute() };
    this.mode = box;
    void routeHealth(this.api).then((line) => {
      box.health = line;
      if (this.mode === box) this.redraw();
    });
  }

  /** The Route box: type, Enter asks the steward, Enter on a card runs it, `x` declines and closes. */
  private async routeModeKey(m: Extract<Mode, { k: "route" }>, k: string): Promise<void> {
    const step = routeKey(m, k);
    if (step === "back") return void (this.mode = m.back);
    if (step === "ask") {
      m.busy = true;
      this.redraw();
      const card = await this.run(() => routeAsk(this.api, m.typed!.trim()));
      m.busy = false;
      if (card) (m.card = card), (m.typed = null);
      return;
    }
    if (!m.card) return;
    if (step === "decline") {
      await this.run(() => routeDecline(this.api, m.card!));
      this.mode = m.back;
      return;
    }
    if (step !== "confirm") return;
    m.busy = true;
    this.redraw();
    const out = await this.run(() => routeConfirm(this.api, m.card!));
    m.busy = false;
    if (!out) return;
    this.mode = m.back;
    this.say(out.note);
    if (out.openPane) {
      const found = this.panes.find((x) => x.paneId === out.openPane);
      if (found) await this.openPane(found);
    }
    await this.poll();
  }

  private async paneKey(m: Extract<Mode, { k: "pane" }>, k: string): Promise<void> {
    const id = encodeURIComponent(m.id);
    if (m.later) return this.laterKey(m, m.later, k);
    if (m.model) return this.modelBoxKey(m, m.model, k);
    if (m.open) return this.openBoxKey(m, m.open, k);
    if (m.pin) return this.pinBoxKey(m, m.pin, k);
    if (m.naming) return this.paneNameKey(m, m.naming, k);
    if (m.attach) return this.attachBoxKey(m, m.attach, k);
    if (m.snipNew) return this.snippetNewKey(m, m.snipNew, k);
    if (m.snip) return this.snippetBoxKey(m, m.snip, k);
    if (m.keys) {
      if (k === KEYS_EXIT) m.keys = false;
      else {
        const shell = isShellPane(this.panes, m.id);
        const body = paneKeyBody(k, shell);
        if (body) {
          await this.run(() => pressKey(this.api, m.id, body, shell));
          await this.peek();
        } else if ([...k].length === 1) this.say(keysRefusal);
      }
      return;
    }
    if (m.find?.typing) {
      if (k === "esc") m.find = undefined;
      else if (k === "enter") m.find.typing = false;
      else if (k === "backspace") this.findText(m, [...m.find.query].slice(0, -1).join(""));
      else if ([...k].length === 1) this.findText(m, m.find.query + k);
      return;
    }
    if (m.typing !== null) {
      if (await this.wordingKey(m, k)) return;
      if (this.atKey(m, k)) return;
      if (await this.shellTab(m, k)) return;
      if (this.shellRecall(m, k)) return this.redraw();
      if (k === REPLY_MODE_KEY && this.paneAgent(m.id)) return this.setReplyMode(m.id);
      const step = this.editBox(m, k);
      if (step.out) m.recall = undefined;
      if (step.out === "send") {
        let sent = false;
        if (step.text.trim() && !(await this.forward(m, step.text))) {
          if (isShellPane(this.panes, m.id)) await this.runCommand(m, step.text);
          else sent = !!(await this.run(() => this.api.post(`/api/panes/${id}/send`, { text: sentText(step.text, this.replyModes.get(m.id)) })));
        }
        if (!(sent && (await this.leaveAfterSend(m)))) await this.peek();
      }
      return;
    }
    if (m.visual) {
      const view = Math.max(1, this.size().h - 5);
      const page = Math.max(3, view - 1);
      if (k === "esc" || k === "q" || k === "v" || k === "V") m.visual = undefined;
      else if (k === "y") {
        const text = selectedText(m.lines, m.visual);
        const [start, end] = selectedRange(m.visual);
        const count = end - start + 1;
        m.visual = undefined;
        copyToClipboard(text);
        this.say(`Copied ${count} line${count === 1 ? "" : "s"}.`);
      } else if (moveVisual(m.visual, k, m.lines.length, page)) {
        // Keep the moving visual cursor inside the visible viewport.
        const cur = m.visual.cursor;
        const top = m.from >= 1e9 ? Math.max(0, m.lines.length - view) : m.from;
        if (cur < top) m.from = cur;
        else if (cur >= top + view) m.from = cur - view + 1;
      }
      return;
    }
    if (m.ask?.info && !m.approval?.shown) {
      const blocked = k === "enter" ? askBlocked(m.ask) : null;
      if (blocked) this.say(blocked, true);
      const step = askKey(m.ask, k);
      if (step === "send") {
        const form = m.ask;
        const done = await this.run(() => sendAsk(this.api, m.id, form));
        if (done) m.ask = done;
        if (!(done && (await this.leaveAfterSend(m)))) await this.peek();
      }
      if (step) return;
    }
    if (m.find) {
      if (k === "esc") return void (m.find = undefined);
      if (k === "n") return this.stepFind(m, 1);
      if (k === "N") return this.stepFind(m, -1);
      if (k === "/") return void (m.find.typing = true);
    }
    const view = Math.max(1, this.size().h - 5);
    const page = Math.max(3, view - 1);
    const offer = this.suggestedFor(m.id);
    if (k === "q" || k === "esc" || k === "backspace") this.mode = { k: "list" }; // typing and find consumed Backspace above
    else if (scrollKey(m, Math.max(0, m.lines.length - view), page, k)) return;
    else if (m.approval?.shown && approvalChoice(m.approval.shown, k) !== null) {
      const shown = m.approval.shown;
      const done = await this.run(() => answerApproval(this.api, m.id, shown, approvalChoice(shown, k)!));
      if (done) m.approval = done;
      if (!(done && (await this.leaveAfterSend(m)))) await this.peek();
    } else if (k === "s" && offer) {
      const note = await this.run(() => sendSuggestion(this.api, m.id, offer));
      if (note) this.say(note);
      if (!(note && (await this.leaveAfterSend(m)))) await this.peek();
    } else if (k === "B") {
      this.afterSend = cycleAfterSend(this.afterSend);
      this.say(afterSendNote(this.afterSend));
    } else if (k === "S") await this.openNextOffer(m.id);
    else if (k === "]" || k === "[") await this.openStepPane(m.id, k === "]" ? 1 : -1);
    else if (k === "o") await this.openWaiting(m.id);
    else if (k === "/" && !m.ask?.info && !m.approval?.shown) m.find = { query: "", index: -1, typing: true };
    else if ((k === "v" || k === "V") && m.lines.length > 0) {
      const at = Math.min(m.lines.length - 1, Math.max(0, (m.at ?? Math.max(0, m.lines.length - view)) + Math.min(view, m.lines.length) - 1));
      m.visual = { anchor: at, cursor: at };
    } else if (k === "i") (m.find = undefined), (m.visual = undefined), (m.typing = "");
    else if (k === "K") m.keys = true;
    else if (k === "a") m.attach = startAttach();
    else if (k === "b") await this.openGit(m);
    else if (k === "~") await this.openConsole();
    else if (k === "f") await this.openExplorer(m);
    else if (k === "l") this.openLater(m);
    else if (k === "M") this.openModel(m);
    else if (k === "O") await this.askOpen(m);
    else if (k === "C") this.askCompact(m);
    else if (k === "L") this.askClear(m);
    else if (k === "H" || k === "Z") this.shared(m, k === "Z");
    else if (k === "X") this.closeOpen(m.id);
    else if (RELAUNCH_KEYS[k]) this.askRelaunch(m, RELAUNCH_KEYS[k]);
    else if (k === "P") await this.openPin(m);
    else if (k === "E") this.openName(m);
    else if (k === "D") await this.askAccount(m);
    else if (k === ";") await this.openSnippets(m);
    else if (k === "T") {
      if (this.paneAgent(m.id)) await this.openTranscript(m);
      else this.say("Only a pane running an agent has a transcript.", true);
    }
    else if (k === "I") await this.openImages(m);
    else if (k === "d") await this.openVi(m); // dịch: U is taken by relaunch-and-resume
    else if (k === "Q") await this.showQueued(m);
    else if (k === "w") await this.openSteward(m);
    else if (k === "p" || k === "W") await this.flagOpen(m.id, k === "p" ? "pin" : "watch");
    else if (k === "r") await this.peek();
    else if (PANE_KEYS[k]) {
      await this.run(() => this.api.post(keyRoute(m.id, isShellPane(this.panes, m.id)), { key: PANE_KEYS[k] }));
      await this.peek();
    }
  }

  /** `p` and `W` in an open pane: pin it, or ask for a note when its run ends; the next poll puts the mark on its title. */
  private async flagOpen(id: string, flag: PaneFlag): Promise<void> {
    const p = this.panes.find((x) => x.paneId === id);
    const note = p && (await this.run(() => flipFlag(this.api, p, flag)));
    if (note) this.say(note), await this.poll();
  }

  /** `~` from the lists or an open pane: the Console of the last project used, or of the pane's own project, or a picker. */
  private async openConsole(draft = "", paneId?: string): Promise<void> {
    const r = await this.run(() => this.api.get<{ projects: Project[] }>("/api/projects"));
    if (!r) return;
    const back = this.mode;
    if (back.k === "pane") delete back.consoleBadge; // read in the Console, so the count is asked again on return
    const from = back.k === "pane" ? back.id : paneId;
    const own = from ? projectOf(this.panes.find((p) => p.paneId === from)?.cwd ?? "") : null;
    const project = [own, this.consoleProject].find((n) => n && r.projects.some((p) => p.name === n)) ?? null;
    const m: Extract<Mode, { k: "console" }> = { k: "console", back, ...startConsole(r.projects, project, draft) };
    this.mode = m;
    await this.loadConsole(m);
  }

  private async loadConsole(m: Extract<Mode, { k: "console" }>): Promise<void> {
    if (!m.project) return;
    const project = m.project;
    const r = await this.run(() => this.api.get<{ cwd: string; runs: ConsoleRun[] }>(consolePath(project)));
    if (!r || this.mode !== m || m.project !== project) return;
    m.cwd = r.cwd;
    m.runs = [...r.runs].reverse();
    this.redraw();
  }

  /** The global Console: Enter runs the typed command in the chosen project, `s` stops the newest running one, `p` picks another project. */
  private async consoleKey(m: Extract<Mode, { k: "console" }>, k: string): Promise<void> {
    const step = consoleKey(m, k);
    if (step === "back") {
      this.mode = m.back;
      if (this.mode.k === "pane") await this.peek(); // the pane went on while the Console was open
    } else if (step === "choose") {
      const p = shownPicks(m)[m.pick?.sel ?? 0];
      if (!p) return;
      (m.project = p.name), (m.runs = []), (m.pick = null), (m.typed = m.draft ?? ""), (m.draft = undefined), (m.from = Number.MAX_SAFE_INTEGER);
      this.consoleProject = p.name;
      await this.loadConsole(m);
    } else if (step === "projects") m.pick = { query: "", sel: Math.max(0, m.projects.findIndex((p) => p.name === m.project)) };
    else if (step === "run" && m.project && m.typed !== null) {
      const command = m.typed.trim();
      if (await this.run(() => this.api.post(consolePath(m.project!), { command }))) {
        (m.typed = ""), (m.recall = -1), (m.from = Number.MAX_SAFE_INTEGER);
        await this.loadConsole(m);
      }
    } else if (step === "complete" && m.typed !== null) {
      const line = m.typed;
      const r = await this.run(() => this.api.get<{ commands: string[] }>(historyPath(line)));
      if (!r || this.mode !== m || m.typed !== line) return; // a key typed meanwhile wins over the answer
      if (r.commands[0]) (m.typed = r.commands[0]), (m.recall = -1), this.redraw();
      else this.say("Nothing in the shell history continues this line.", true);
    } else if (step === "stop") {
      const r = runningRun(m);
      if (!r) this.say("Nothing is running.", true);
      else if (m.project && (await this.run(() => this.api.post(consolePath(m.project!, `/${r.id}/stop`))))) await this.loadConsole(m);
    } else if (step === "reload") await this.loadConsole(m);
    else if (!m.pick && m.typed === null) {
      const view = Math.max(1, this.size().h - 5);
      scrollKey(m, Math.max(0, consoleLines(m, this.size().w).length - view), Math.max(3, view - 1), k);
    }
  }

  private async showProjects(): Promise<void> {
    const r = await this.run(() => this.api.get<{ projects: Project[]; opens?: OpenTarget }>("/api/projects"));
    if (r) this.mode = { k: "projects", ...startProjects(r.projects, r.opens, this.recentProjects) };
  }

  /** Typing filters the folders, Tab picks what starts, → reads one (git, panes, sessions), Enter opens one in a new pane and shows it; `N` sends an issue note to the chosen project's agent. */
  private async projectsKey(m: Extract<Mode, { k: "projects" }>, k: string): Promise<void> {
    if (m.busy) return;
    let step: ProjectsStep = null;
    if (m.detail) {
      const d = detailKey(m.detail, k);
      if (d === "back") m.detail = null;
      else if (d === "open") step = "open";
      else if (d) await this.openPick(m, d);
      if (step !== "open") return;
    } else step = projectsKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    const p = shownProjects(m)[m.sel];
    if (step === "detail") {
      const r = p && (await this.run(() => this.api.get<ProjectDetail>(detailPath(p.name))));
      if (r && this.mode === m) m.detail = { ...r, name: p!.name };
      return;
    }
    if (step === "send") {
      const text = (m.note ?? "").trim();
      if (!p || !text) return;
      m.busy = true;
      this.redraw();
      const r = await sendNote(this.api, p.name, text);
      m.busy = false;
      if ("note" in r) return this.say(r.note, true);
      m.note = null;
      this.recentProjects = pushRecent(this.recentProjects, p.name);
      // As on the phone: a note nothing could type yet (a fresh agent, one mid-question) waits in that pane's box as a draft.
      if (!r.sent && r.reason) this.say(r.reason);
      this.tab = "panes";
      this.mode = { k: "pane", id: r.paneId, title: p.name, lines: [], typing: r.sent ? null : text, from: Number.MAX_SAFE_INTEGER };
      await this.peek();
      return;
    }
    if (step !== "open" || !p) return;
    m.busy = true;
    this.redraw();
    const r = await openIn(this.api, p, m.start);
    m.busy = false;
    if ("note" in r) return this.say(r.note, r.bad);
    this.recentProjects = pushRecent(this.recentProjects, p.name);
    this.tab = "panes";
    this.mode = { k: "pane", id: r.paneId, title: p.name, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    await this.peek();
  }

  /** A pane or session chosen in a project's detail: a pane opens as it does from the list, a session reads, and Esc in it comes back to the detail. */
  private async openPick(m: Extract<Mode, { k: "projects" }>, pick: DetailPick): Promise<void> {
    if ("pane" in pick) {
      this.tab = "panes";
      this.mode = { k: "pane", id: pick.pane.paneId, title: pick.pane.name, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
      return this.peek();
    }
    const s = pick.session;
    const r = await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(`/api/sessions/${encodeURIComponent(s.id)}?limit=60`));
    if (r && this.mode === m) this.mode = { k: "read", id: s.id, title: s.title, entries: r.entries, cursor: r.cursor, from: Number.MAX_SAFE_INTEGER, back: m };
  }

  /** `f` on the Sessions tab: words typed are searched in the latest sessions, Enter opens the chosen message with the transcript from there on, and Esc in it comes back to the results. */
  private async searchKey(m: Extract<Mode, { k: "search" }>, k: string): Promise<void> {
    if (m.busy) return;
    const step = searchKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    if (step === "short") return this.say("Type at least 2 letters to search.", true);
    if (step === "search") {
      const query = m.text.trim();
      m.busy = true;
      this.redraw();
      const found = await this.run(() => searchSessions(this.api, query, m.scope));
      m.busy = false;
      if (!found) return;
      Object.assign(m, { found, shown: query, sel: 0 });
    } else if (step === "open") {
      const pick = searchPicks(m)[m.sel];
      const r = pick && (await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(hitPath(pick))));
      if (pick && r && this.mode === m) this.mode = { k: "read", id: pick.session.id, title: pick.session.title || pick.session.project, entries: r.entries, cursor: r.cursor, from: 0, back: m };
    }
  }

  private async openPins(): Promise<void> {
    const r = await this.run(() => this.api.get<{ pins: Pin[] }>(PINS_PATH));
    if (r) this.mode = { k: "pins", ...startPins(r.pins) };
  }

  /** The pinned messages: ↑↓ choose, `/` filters, Enter reads that session from the message. */
  private async pinsKey(m: Extract<Mode, { k: "pins" }>, k: string): Promise<void> {
    const step = pinsKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    const pin = step === "open" ? shownPins(m)[m.sel] : undefined;
    const r = pin && (await this.run(() => this.api.get<{ entries: Entry[]; cursor: number | null }>(pinPath(pin))));
    if (pin && r && this.mode === m) this.mode = { k: "read", id: pin.session, title: pin.title || pin.project || pin.session.slice(0, 8), entries: r.entries, cursor: r.cursor, from: 0, back: m };
  }

  private async openAlerts(): Promise<void> {
    const r = await this.run(() => this.api.get<{ alerts: AlertItem[] }>(ALERTS_PATH));
    if (r) this.mode = { k: "alerts", ...startAlerts(r.alerts) };
  }

  /** The recent alerts: ↑↓ choose, `/` filters, `H` keeps the held ones, Enter opens the pane or screen an alert was about. */
  private async alertsKey(m: Extract<Mode, { k: "alerts" }>, k: string): Promise<void> {
    const step = alertsKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    if (step === "clear") {
      this.mode = { k: "confirm", text: CLEAR_ALERTS_QUESTION, back: m, run: async () => {
        if (!(await this.run(() => this.api.post("/api/alerts/clear")))) return;
        (m.alerts = []), (m.sel = 0);
        this.say("Cleared the recent alerts.");
      } };
      return;
    }
    const to = step === "open" ? alertTarget(shownAlerts(m)[m.sel]!) : undefined;
    if (step !== "open") return;
    if (!to) return this.say("That alert has nowhere to open.", true);
    this.mode = { k: "list" };
    if ("tab" in to) return void (this.tab = to.tab);
    const p = this.panes.find((x) => x.paneId === to.pane);
    if (p) await this.openPane(p);
    else this.say("That pane has closed.", true);
  }

  private async openTask(): Promise<void> {
    const list = this.taskList;
    const task = list?.tasks[this.sel.tasks];
    if (!list || !task) return;
    const project = task.project ?? list.project;
    const r = await this.run(() => this.api.get<{ task: TaskDetail }>(taskDetailPath(project, task.task_id)));
    if (r) this.mode = { k: "task", title: task.task_id, ...startTaskDetail(project, task.task_id, r.task) };
  }

  /** One task read in full: ↑↓ scroll, `n` types a note that Enter adds to it, `r` reads it again, `q` back to the list. */
  private async taskKey(m: Extract<Mode, { k: "task" }>, k: string): Promise<void> {
    const reload = async () => {
      const r = await this.run(() => this.api.get<{ task: TaskDetail }>(taskDetailPath(m.project, m.id)));
      if (r && this.mode === m) m.task = r.task;
      return Boolean(r);
    };
    if (m.note !== null) {
      const step = noteKey(m, k);
      if (step === "cancel") m.note = null;
      else if (step === "save" && (await this.run(() => addNote(this.api, m, m.note ?? "")))) {
        m.note = null;
        this.say(`Added a note to ${m.id}.`);
        if (await reload()) m.from = Number.MAX_SAFE_INTEGER; // a new note goes last
      }
      return;
    }
    const view = Math.max(1, this.size().h - 5);
    if (k === "q" || k === "esc" || k === "backspace") this.mode = { k: "list" };
    else if (k === "n") m.note = "";
    else if (k === "s") this.mode = { k: "taskStatus", back: m, ...startStatusPick(m.project, m.id, m.task?.status ?? "") };
    else if (k === "r") await reload();
    else if (m.task) scrollKey(m, Math.max(0, taskDetailLines(m.task, this.size().w).length - view), Math.max(3, view - 1), k);
  }

  private pickStatus(): void {
    const task = this.taskList?.tasks[this.sel.tasks];
    if (task && this.taskList) this.mode = { k: "taskStatus", back: this.mode, ...startStatusPick(task.project ?? this.taskList.project, task.task_id, task.status) };
  }

  /** The status picker over a task: a digit or Enter sets it, then the list (and the open task) read the board again. */
  private async taskStatusKey(m: Extract<Mode, { k: "taskStatus" }>, k: string): Promise<void> {
    const step = statusKey(m, k);
    if (step === null) return;
    this.mode = m.back;
    if (step === "back") return;
    if (step === m.current) return this.say(`${m.id} is already ${step}.`);
    if (!(await this.run(() => setTaskStatus(this.api, m, step)))) return;
    this.say(`${m.id} is now ${step}.`);
    await this.loadTasks();
    const open = m.back;
    if (open.k !== "task") return;
    const r = await this.run(() => this.api.get<{ task: TaskDetail }>(taskDetailPath(m.project, m.id)));
    if (r) open.task = r.task;
  }

  private async openDevices(): Promise<void> {
    const r = await this.run(() => this.api.get<{ devices: DeviceItem[] }>(DEVICES_PATH));
    if (r) this.mode = { k: "devices", ...startDevices(r.devices, await connectionOf(this.api)) };
  }

  private async loadCompactions(m: Extract<Mode, { k: "compactions" }>): Promise<void> {
    const r = await this.run(() => this.api.get<{ summary: CompactionSummary }>(COMPACTIONS_PATH));
    if (r && this.mode === m) m.report = r.summary;
  }

  private async openCompactions(): Promise<void> {
    const m: Extract<Mode, { k: "compactions" }> = { k: "compactions", ...startCompactions(null) };
    this.mode = m;
    await this.loadCompactions(m);
  }

  /** What the compactions freed: scroll, `r` reads the logs again. */
  private async compactionsKey(m: Extract<Mode, { k: "compactions" }>, k: string): Promise<void> {
    const step = compactionsKey(m, k);
    if (step === "back") this.mode = { k: "list" };
    else if (step === "reload") await this.loadCompactions(m);
  }

  private async loadBreakdown(m: Extract<Mode, { k: "breakdown" }>): Promise<void> {
    const { source, range } = m;
    const r = await this.run(() => this.api.get<StatsReport>(breakdownPath(m)));
    // The agent or range may have moved on while the answer was on its way.
    if (r && this.mode === m && m.source === source && m.range === range) m.report = r;
  }

  /** Opens on the agent with the most requests in the range, the one most likely to be asked about. */
  private async openBreakdown(): Promise<void> {
    const busiest = this.stats.filter((a) => a.available).sort((a, b) => b.requests - a.requests)[0];
    const m: Extract<Mode, { k: "breakdown" }> = { k: "breakdown", ...startBreakdown(busiest?.source ?? "omp", this.range) };
    this.mode = m;
    await this.loadBreakdown(m);
  }

  /** Models and projects of one agent: arrows pick the agent, brackets the range, `r` reads again. */
  private async breakdownKey(m: Extract<Mode, { k: "breakdown" }>, k: string): Promise<void> {
    const step = breakdownKey(m, k);
    if (step === "back") this.mode = { k: "list" };
    else if (step === "reload") await this.loadBreakdown(m);
  }

  private async openSettings(): Promise<void> {
    const r = await this.run(() => readSettings(this.api));
    if (r) this.mode = { k: "settings", ...r };
  }

  /** The server-wide alert settings: a key changes the chosen row and sends it at once; a refused change leaves the row as it was. */
  private async settingsKey(m: Extract<Mode, { k: "settings" }>, k: string): Promise<void> {
    const step = settingsKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    if (!step) return;
    if (typeof step === "object" && "bad" in step) return this.say(step.bad, true);
    const note = await this.run(() => applySetting(this.api, m, step));
    if (note) this.say(note);
  }

  private async loadPlan(m: Extract<Mode, { k: "plan" }>): Promise<void> {
    const r = await this.run(() => this.api.get<PlanData & { ok: boolean }>(PLAN_PATH));
    if (r && this.mode === m) m.data = r;
  }

  private async openPlan(): Promise<void> {
    const m: Extract<Mode, { k: "plan" }> = { k: "plan", ...startPlan(null) };
    this.mode = m;
    await this.loadPlan(m);
  }

  /** The Monitor's plan: `n` writes one now and `a` starts or stops the automatic run, a line number and `s`, `<` or `>` edit that line, `d`, `o`, `t` and `m` set the daily writing, `c` asks about the plan; the server's refusal (a plan being written, a run going) is shown as worded. */
  private async planKey(m: Extract<Mode, { k: "plan" }>, k: string): Promise<void> {
    if (m.scope) return this.scopeKey(m, m.scope, k);
    if (m.linePane) return this.linePaneKey(m, m.linePane, k);
    const step = planKey(m, k);
    const box = m.typed;
    // The model list is asked when the box opens, so Tab has it by the time a name is half typed.
    if (box?.field === "model" && !box.models) void loadPlanModels(this.api).then((models) => void (box.models = models));
    if (step === "back") return void (this.mode = { k: "list" });
    if (step === "reload") return this.loadPlan(m);
    if (step === "panes") return this.openScope(m);
    if (!step) return;
    if (typeof step === "object" && "bad" in step) return this.say(step.bad, true);
    if (typeof step === "object" && "pane" in step) return this.openLinePane(m, step.pane);
    const req = typeof step !== "object" ? planRequest(step) : "edit" in step ? lineRequest(step.edit) : "talk" in step ? talkRequest(step.talk) : settingsRequest(m.data!.settings, step.set);
    const r = await this.run(() => this.api.post<{ started?: boolean }>(req.path, req.body));
    // A question put while a plan is being written is dropped by the server; the text stays typed so it is not lost, as after a refusal.
    const talk = typeof step === "object" && "talk" in step ? step.talk : null;
    if (talk !== null && (!r || r.started === false)) m.typed = { field: "talk", text: talk };
    if (talk !== null && r?.started === false) this.say("A plan is being written: send it again when it is done.", true);
    else if (r) this.say(req.done);
    await this.loadPlan(m);
  }

  /** The panes the plan is for are those the monitor lists, read again so a pane opened a moment ago is there. */
  private async openScope(m: Extract<Mode, { k: "plan" }>): Promise<void> {
    const r = await this.run(() => this.api.get<MonitorData>("/api/monitor"));
    if (!r || this.mode !== m || !m.data) return;
    if (r.panes.length < 2) return this.say("Only one pane is open, so the plan is for it.", true);
    m.scope = startScope(r.panes, m.data.settings.paneIds);
  }

  /** The panes a line can go to are those the monitor lists, read again so a pane opened a moment ago is there. */
  private async openLinePane(m: Extract<Mode, { k: "plan" }>, index: number): Promise<void> {
    const line = m.data?.plan?.lines[index];
    const r = await this.run(() => this.api.get<MonitorData>("/api/monitor"));
    if (!r || this.mode !== m || !line) return;
    if (!r.panes.length) return this.say("No pane is open: open one for the project first.", true);
    m.linePane = startLinePane(index, line.task, r.panes, line.paneId);
  }

  /** The pane of one line: a pick is saved at once; a refusal (a pane waiting on you, one closed meanwhile) is shown as worded and the list stays. */
  private async linePaneKey(m: Extract<Mode, { k: "plan" }>, s: NonNullable<Extract<Mode, { k: "plan" }>["linePane"]>, k: string): Promise<void> {
    const step = linePaneKey(s, k);
    if (step === "back") return void (m.linePane = null);
    if (!step) return;
    if ("bad" in step) return this.say(step.bad, true);
    const req = linePaneRequest(s, step.set);
    if (!(await this.run(() => this.api.post(req.path, req.body)))) return;
    m.linePane = null;
    this.say(req.done);
    await this.loadPlan(m);
  }

  /** The choice of panes: a tick is saved at once; a refusal leaves the boxes as they were. */
  private async scopeKey(m: Extract<Mode, { k: "plan" }>, s: NonNullable<Extract<Mode, { k: "plan" }>["scope"]>, k: string): Promise<void> {
    const step = scopeKey(s, k);
    if (step === "back") return void (m.scope = null);
    if (!step) return;
    if ("bad" in step) return this.say(step.bad, true);
    const req = scopeRequest(step.save);
    if (!(await this.run(() => this.api.post(req.path, req.body)))) return;
    s.chosen = step.save;
    this.say(req.done);
    await this.loadPlan(m);
  }

  private async openNotices(): Promise<void> {
    const r = await this.run(() => this.api.get<{ notices: Notice[] }>(NOTICES_PATH));
    if (!r) return;
    this.noticeUnread = unreadNotices(r.notices);
    this.mode = { k: "pcNotices", ...startNotices(r.notices) };
  }

  /** The PC's desktop notifications: Enter marks the chosen one read, `M` all of them, `u` one unread again, `x` drops the read ones after a yes. */
  private async noticesKey(m: Extract<Mode, { k: "pcNotices" }>, k: string): Promise<void> {
    const step = noticesKey(m, k);
    if (!step) return;
    if (step === "back") return void (this.mode = { k: "list" });
    const at = shownNotices(m)[m.sel];
    const mark = (ids: string[], read: boolean) => this.run(() => markNotices(this.api, ids, read));
    const done = (left: Notice[] | undefined, text = "") => {
      if (!left) return;
      setNotices(m, left);
      this.noticeUnread = unreadNotices(left);
      if (text) this.say(text);
    };
    if (step === "reload") return done(await this.run(() => this.api.get<{ notices: Notice[] }>(NOTICES_PATH).then((r) => r.notices)));
    if (step === "read" && at) return done(await mark([at.id], true));
    if (step === "unread" && at) return done(await mark([at.id], false));
    if (step === "readAll") return done(await mark(m.notices.filter((n) => n.readAt === null).map((n) => n.id), true), "Marked every notice read.");
    if (step === "clear") {
      this.mode = { k: "confirm", text: CLEAR_READ_QUESTION, back: m, run: async () => done(await this.run(() => clearReadNotices(this.api)), "Dropped the read notices.") };
    }
  }

  private async openFolders(): Promise<void> {
    const r = await this.run(() => readFolders(this.api));
    if (r) this.mode = { k: "folders", ...startFolders(r) };
  }

  /** The folders routines are read from: Enter adds an open terminal's folder, `n` types one, `x` stops reading the chosen one; the server's refusal is shown as worded. */
  private async foldersKey(m: Extract<Mode, { k: "folders" }>, k: string): Promise<void> {
    const step = foldersKey(m, k);
    if (!step) return;
    if (step === "back") return void (this.mode = { k: "list" });
    if (typeof step === "object" && "bad" in step) return this.say(step.bad, true);
    const left = await this.run(() => (step === "reload" ? readFolders(this.api) : changeFolders(this.api, step)));
    if (!left) return;
    setFolders(m, left);
    m.typed = null;
    if (typeof step === "object") this.say("add" in step ? "Added; its routines show up on the Inbox." : "Stopped reading it.");
  }

  /** The paired devices: `x` signs the chosen one out and `X` every other, each after a yes; `r` reads the list again. */
  private async devicesKey(m: Extract<Mode, { k: "devices" }>, k: string): Promise<void> {
    const step = devicesKey(m, k);
    if (step === "back") return void (this.mode = { k: "list" });
    const d = m.devices[m.sel];
    const reload = async () => {
      const r = await this.run(() => this.api.get<{ devices: DeviceItem[] }>(DEVICES_PATH));
      if (r) setDevices(m, r.devices);
    };
    if (step === "reload") return reload();
    if (step === "pair") {
      const code = await this.run(() => makePair(this.api));
      if (code) m.pair = code;
      return;
    }
    if (step === "copy" && m.pair) {
      copyToClipboard(m.pair.url);
      return this.say("Copied the pairing link.");
    }
    if (step !== "revoke" && step !== "revokeOthers") return;
    const one = step === "revoke" ? d : null;
    this.mode = {
      k: "confirm",
      text: one ? revokeQuestion(one) : revokeOthersQuestion(m.devices),
      back: m,
      run: async () => {
        const left = await this.run(() => revoke(this.api, one ?? null));
        if (!left) return;
        setDevices(m, left);
        this.say(one ? `Signed out ${one.name}.` : "Signed out the other devices.");
      },
    };
  }

  /** The agents a quota-stopped routine offers: ↑↓ choose, Enter sets it and retries, Esc back. */
  private async agentKey(m: Extract<Mode, { k: "agent" }>, k: string): Promise<void> {
    if (k === "q" || k === "esc") return void (this.mode = { k: "list" });
    m.sel = queuedMove(m.sel, m.others.length, k);
    const agent = m.others[m.sel];
    if (k !== "enter" || !agent) return;
    const base = `/api/routines/${encodeURIComponent(m.routine)}`;
    this.mode = { k: "list" };
    if (await this.run(() => this.api.post(`${base}/option`, { key: "agent", value: agent }))) {
      if (await this.run(() => this.api.post(`${base}/retry`, {}))) this.say(`Retrying ${m.routine} with ${agent}.`);
    }
    await this.poll();
  }

  private async showQueued(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const r = await this.run(() => this.api.get<{ items: Queued[] }>(`/api/queued?pane=${encodeURIComponent(m.id)}`));
    if (r) this.mode = { k: "queued", id: m.id, title: m.title, items: r.items, sel: 0 };
  }

  /** `w` in an open pane: the steward's plain-words report, for a tmux or a rex pane alike. */
  private async openSteward(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const s: Extract<Mode, { k: "steward" }> = { k: "steward", id: m.id, title: m.title, from: 0, ...stewardWorking() };
    this.mode = s;
    await this.reportTo(s, "");
  }

  /** `t` on the Panes list: the steward's report across every agent pane, as the phone's band above the list gives it; `a` asks it a question. */
  private async openDeskSteward(): Promise<void> {
    const s: Extract<Mode, { k: "steward" }> = { k: "steward", id: null, title: "All panes", from: 0, ...stewardWorking() };
    this.mode = s;
    await this.reportTo(s, "");
  }

  /** Asks for the report, or for the answer to `ask`; the screen shows the working row meanwhile and the answer when it lands. */
  private async reportTo(s: Extract<Mode, { k: "steward" }>, ask: string): Promise<void> {
    Object.assign(s, stewardWorking(ask), { from: 0, asking: undefined });
    this.redraw();
    const r = await askSteward(this.api, s.id, ask, () => this.mode !== s);
    if (r && this.mode === s) (Object.assign(s, r), this.redraw());
  }

  private async stewardKey(m: Extract<Mode, { k: "steward" }>, k: string): Promise<void> {
    if (m.naming) {
      const r = m.naming;
      const done = renameKey(r, k);
      if (done !== "typing") m.naming = undefined;
      if (done === "save") {
        await this.saveName(r);
        const p = this.panes.find((x) => x.paneId === r.id);
        if (p) m.title = p.name ?? p.cwd.split("/").pop() ?? p.paneId; // as openPane titles it, so Esc back shows the new name
      }
      return this.redraw();
    }
    const named = m.id === null ? undefined : this.panes.find((p) => p.paneId === m.id);
    if (k === "n" && named) return void ((m.naming = startRename(named)), this.redraw());
    if (m.asking) {
      const step = askBoxKey(m.asking, k);
      if (step === "typing") return;
      const text = m.asking.text.trim();
      m.asking = undefined;
      return step === "ask" ? this.reportTo(m, text) : this.redraw();
    }
    if (k === "a" && m.state !== "working") return void ((m.asking = { text: "" }), this.redraw());
    if (k === "q" || k === "esc") {
      if (m.id === null) return void (this.mode = { k: "list" });
      return void (this.mode = { k: "pane", id: m.id, title: m.title, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER }), await this.peek();
    }
    if (/^[1-9]$/.test(k) && m.state === "done") {
      const n = Number(k) - 1;
      if (n >= m.sends.length) return this.openProposed(m, n - m.sends.length);
      const said = await sendProposal(this.api, m, n);
      if (said) this.say(said);
      return this.redraw();
    }
    scrollKey(m, 0, Math.max(3, this.size().h - 6), k);
  }

  /** A digit past the proposed messages opens the project the steward found no agent in, and goes to its new pane. */
  private async openProposed(m: Extract<Mode, { k: "steward" }>, n: number): Promise<void> {
    const pending = openProposal(this.api, m, n);
    this.redraw();
    const r = await pending;
    if (!r) return this.redraw();
    this.tab = "panes";
    this.mode = { k: "pane", id: r.paneId, title: r.name, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    await this.peek();
  }

  /** What waits for this pane: ↑↓ choose, `e` edits in Later, `x` takes one back out, Esc returns to the pane. */
  private async queuedKey(m: Extract<Mode, { k: "queued" }>, k: string): Promise<void> {
    if (k === "q" || k === "esc") return void (this.mode = { k: "pane", id: m.id, title: m.title, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER }), await this.peek();
    m.sel = queuedMove(m.sel, m.items.length, k);
    const item = m.items[m.sel];
    if (k === "e" && item) {
      const warn = editQueuedPrompt("", item.pictures ?? 0);
      if (warn) return void (this.mode = { k: "confirm", text: `${warn} (y/n)`, back: m, run: () => this.editQueued(m, item) });
      return this.editQueued(m, item);
    }
    if (k !== "x" || !item) return;
    if (await this.run(() => this.api.post(`/api/queued/${encodeURIComponent(item.id)}/cancel`, {}))) this.say("Taken back out.");
    const r = await this.run(() => this.api.get<{ items: Queued[] }>(`/api/queued?pane=${encodeURIComponent(m.id)}`));
    if (r) (m.items = r.items), (m.sel = Math.min(m.sel, Math.max(0, r.items.length - 1)));
  }

  private async editQueued(m: Extract<Mode, { k: "queued" }>, item: Queued): Promise<void> {
    if (!(await this.run(() => this.api.post(`/api/queued/${encodeURIComponent(item.id)}/cancel`, {})))) return;
    const sched = queuedSchedule(item.notBefore, item.createdAt);
    const next: Extract<Mode, { k: "pane" }> = { k: "pane", id: m.id, title: m.title, lines: [], typing: null, from: Number.MAX_SAFE_INTEGER };
    this.mode = next;
    this.openLater(next, item.text, sched.hhmm ?? "");
    await this.peek();
  }

  private openModel(m: Extract<Mode, { k: "pane" }>): void {
    if (!modelAgent(this.paneAgent(m.id))) return this.say("Only an omp or Claude Code pane can change its model.", true);
    if (this.modelFor === m.id) return this.say(modelWaiting, true);
    m.find = undefined;
    const box: ModelBox = { text: "" };
    m.model = box;
    void loadModels(this.api).then((models) => void (box.models = models));
    void this.api.get<PaneAccount>(`/api/panes/${encodeURIComponent(m.id)}/account`).then((acc) => {
      if (acc?.context?.model && m.model === box && box.text === "") (box.text = acc.context.model), this.redraw();
    }, () => {});
  }

  /** The model name, then Enter: a busy agent is waited out in the background, so the pane stays usable meanwhile. */
  private async modelBoxKey(m: Extract<Mode, { k: "pane" }>, box: ModelBox, k: string): Promise<void> {
    const step = modelKey(box, k);
    if (step === "typing") return;
    m.model = undefined;
    if (step === "cancel") return;
    this.modelFor = m.id;
    const left = () => this.mode.k !== "pane" || this.mode.id !== m.id;
    let told = false;
    const end = await this.run(() => changeModel(this.api, m.id, step.model, { stopped: left, onWaiting: () => told || ((told = true), this.say(modelWaiting)) }));
    this.modelFor = null;
    if (end === "done") this.say(`Model changed to ${step.model}.`);
    else if (end === "gave up") this.say("The agent stayed busy for 10 minutes: press M again when it is idle.", true);
    else if (end === "stopped") this.say("Left the pane: the model was not changed.", true);
    if (!left()) await this.peek();
  }

  /** `O`: the server says where an agent could start (a rex block left at a shell prompt, or an nvim float), as it does for the phone's buttons. */
  private async askOpen(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const running = this.paneAgent(m.id);
    if (running) return this.say(openRefusal(running), true);
    const where = await this.run(() => launchOf(this.api, m.id));
    if (where === undefined || this.mode !== m) return;
    if (!where) return this.say(openRefusal(null), true);
    m.find = undefined;
    m.open = { where, agent: null, model: "" };
  }

  private async openBoxKey(m: Extract<Mode, { k: "pane" }>, box: OpenBox, k: string): Promise<void> {
    const step = openKey(box, k);
    if (step === "typing") return;
    m.open = undefined;
    if (step === "cancel") return;
    if (await this.run(async () => (await openAgentIn(this.api, m.id, step.agent, step.model), true))) this.say(`Opening ${step.agent}.`);
    await this.peek();
  }

  /** `;` in an open pane: the saved messages kept for every project and for this pane's. */
  private async openSnippets(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    const cwd = this.panes.find((p) => p.paneId === m.id)?.cwd ?? "";
    const list = await this.run(() => loadSnippets(this.api));
    if (!list || this.mode !== m) return;
    const box = startSnippets(list, projectOf(cwd));
    m.find = undefined;
    if (!box) return void (m.snipNew = { text: "", project: projectOf(cwd) }); // nothing saved here yet: type the first
    m.snip = box;
  }

  /** `n` in the picker (or `;` with none saved) types a new message and `m` rewrites the shown one; Enter keeps the new for this pane's project or writes the changed text back, and the picker reopens on it. */
  private async snippetNewKey(m: Extract<Mode, { k: "pane" }>, box: SnippetNew, k: string): Promise<void> {
    const step = snipNewKey(box, k);
    if (step === "typing") return;
    m.snipNew = undefined;
    if (step === "cancel") return;
    const sv = step.save;
    const id = sv.id; // a const copy: the callback below runs after the narrowing, where `sv.id` alone is not enough
    const out = id ? await this.run(() => changeSaved(this.api, id, sv.text)) : await this.run(() => addSaved(this.api, sv));
    if (!out) return; // a refused save keeps the picker open if it was, and says why
    const again = startSnippets(out.list, projectOf(this.panes.find((p) => p.paneId === m.id)?.cwd ?? ""));
    if (!again) return;
    again.sel = Math.max(0, again.list.findIndex((s) => s.id === out.id));
    m.snip = again;
  }

  private async snippetBoxKey(m: Extract<Mode, { k: "pane" }>, box: SnippetBox, k: string): Promise<void> {
    const step = snippetKey(box, k);
    if (step === "choosing") return;
    if (step === "cancel") return void (m.snip = undefined);
    if ("add" in step) return void (m.snipNew = { text: "", project: projectOf(this.panes.find((p) => p.paneId === m.id)?.cwd ?? "") });
    if ("fix" in step) {
      const s = step.fix;
      if (s.text.includes("\n")) return this.say("That message runs over several lines: change it on the phone.", true);
      return void (m.snipNew = { text: s.text, project: s.project ?? "", id: s.id });
    }
    if ("shift" in step) {
      const s = step.shift;
      const out = await this.run(() => shiftSaved(this.api, s.id, step.by)); // a move the server refuses says why and leaves the picker where it was
      if (!out) return;
      const again = startSnippets(out.list, projectOf(this.panes.find((p) => p.paneId === m.id)?.cwd ?? ""));
      if (!again) return void (m.snip = undefined);
      again.sel = Math.max(0, again.list.findIndex((x) => x.id === s.id)); // the picker follows the message it moved
      m.snip = again;
      if (again.sel === box.sel) this.say("Its place in this list did not change: it moved past a message kept for another project.");
      return;
    }
    if ("drop" in step) {
      const gone = step.drop;
      this.mode = { k: "confirm", text: dropAsk(gone), back: m, run: () => this.removeSaved(m, gone) };
      return;
    }
    m.snip = undefined;
    if ("edit" in step) return void (m.typing = step.edit); // m.snip is undefined here: the message box is full-screen typing
    await this.run(() => this.api.post(`/api/panes/${encodeURIComponent(m.id)}/send`, { text: step.send }));
    await this.peek();
  }

  /** The picker stays open on the message after the deleted one, as the phone's list does; it closes when none is left. */
  private async removeSaved(m: Extract<Mode, { k: "pane" }>, gone: Snippet): Promise<void> {
    const sel = m.snip?.sel ?? 0;
    const list = await this.run(() => dropSaved(this.api, gone.id));
    if (!list) return;
    const box = startSnippets(list, projectOf(this.panes.find((p) => p.paneId === m.id)?.cwd ?? ""));
    if (!box) return (m.snip = undefined), this.say("Removed it; nothing else is saved for this project.");
    box.sel = Math.min(sel, box.list.length - 1);
    m.snip = box;
    this.say("Removed the saved message.");
  }

  /** `E` in an open pane: name it, as the phone's name box in Settings does; a shell pane has no steward report to carry the box. */
  private openName(m: Extract<Mode, { k: "pane" }>): void {
    const p = this.panes.find((x) => x.paneId === m.id);
    if (!p) return this.say("That pane is gone.", true);
    m.find = undefined;
    m.naming = startRename(p);
  }

  private async paneNameKey(m: Extract<Mode, { k: "pane" }>, r: Renaming, k: string): Promise<void> {
    const done = renameKey(r, k);
    if (done === "typing") return;
    m.naming = undefined;
    if (done !== "save") return;
    await this.saveName(r);
    const p = this.panes.find((x) => x.paneId === r.id);
    if (p) m.title = p.name ?? p.cwd.split("/").pop() ?? p.paneId; // as openPane titles it
  }

  private async openPin(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    if (this.paneAgent(m.id) !== "omp") return this.say("Only an omp pane can pin an account; Claude Code uses the one it is signed in with.", true);
    if (this.pinFor === m.id) return this.say(pinWaiting, true);
    const acc = await this.run(() => this.api.get<PaneAccount>(`/api/panes/${encodeURIComponent(m.id)}/account`));
    if (!acc || this.mode !== m) return;
    const box = startPin(acc);
    if (!box) return this.say("omp is not signed in with an account to choose from.", true);
    m.find = undefined;
    m.pin = box;
  }

  /** The phone's "Ask omp which account": only an omp that published none, and only when idle, so a busy one is waited out in the background. */
  private async askAccount(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    if (this.paneAgent(m.id) !== "omp") return this.say("Only an omp pane can be asked which account it uses.", true);
    if (this.pinFor === m.id) return this.say(detectWaiting, true);
    const path = `/api/panes/${encodeURIComponent(m.id)}/account`;
    const acc = await this.run(() => this.api.get<PaneAccount>(path));
    if (!acc || this.mode !== m) return;
    if (!canAsk(acc)) return this.say(detectedNote(acc) ?? "omp already says which account it uses: there is nothing to ask.", true);
    this.pinFor = m.id;
    const left = () => this.mode.k !== "pane" || this.mode.id !== m.id;
    let told = false;
    const end = await this.run(() => detectAccount(this.api, m.id, { stopped: left, onWaiting: () => told || ((told = true), this.say(detectWaiting)) }));
    this.pinFor = null;
    if (end === "done") this.say("Asked omp: it pinned the account it was using to the session.");
    else if (end === "gave up") this.say("The agent stayed busy for 10 minutes: press D again when it is idle.", true);
    else if (end === "stopped") this.say("Left the pane: omp was not asked.", true);
    if (!left()) await this.peek();
  }

  /** The path of a file on this machine, typed in: it is uploaded and `@<path on the server>` is added to the message box. */
  private async attachBoxKey(m: Extract<Mode, { k: "pane" }>, box: AttachBox, k: string): Promise<void> {
    const step = attachKey(box, k);
    if (step === "typing") return;
    if (step === "recent") {
      const list = await this.run(() => recentPictures(this.api));
      if (list && m.attach === box) list.length ? (box.recent = { list, sel: 0 }) : this.say("No picture has been attached yet.", true);
      return;
    }
    m.attach = undefined;
    if (step === "cancel") return;
    if (step === "chosen") {
      (m.typing = withAttached(m.typing ?? "", box.recent!.list[box.recent!.sel]!.path)), (m.ed = undefined);
      return this.say("Attached: press Enter to send it.");
    }
    try {
      this.say("Uploading...");
      const path = await attachFile(this.api, m.id, box.text);
      (m.typing = withAttached(m.typing ?? "", path)), (m.ed = undefined);
      this.say("Attached: press Enter to send it.");
    } catch (e) {
      this.say(e instanceof Error ? e.message : String(e), true);
    }
  }

  /** Choose with the arrows, then Enter: a busy agent is waited out in the background, so the pane stays usable meanwhile. */
  private async pinBoxKey(m: Extract<Mode, { k: "pane" }>, box: PinBox, k: string): Promise<void> {
    const step = pinKey(box, k);
    if (step === "choosing") return;
    m.pin = undefined;
    if (step === "cancel") return;
    this.pinFor = m.id;
    const left = () => this.mode.k !== "pane" || this.mode.id !== m.id;
    let told = false;
    const end = await this.run(() => pinAccount(this.api, m.id, step.account, { stopped: left, onWaiting: () => told || ((told = true), this.say(pinWaiting)) }));
    this.pinFor = null;
    if (end === "done") this.say(`Pinned ${step.account}.`);
    else if (end === "gave up") this.say("The agent stayed busy for 10 minutes: press P again when it is idle.", true);
    else if (end === "stopped") this.say("Left the pane: the account was not pinned.", true);
    if (!left()) await this.peek();
  }

  /** `H` in an open pane: copy the link of its shared omp session; `Z`: stop sharing it after asking. */
  private shared(m: Extract<Mode, { k: "pane" }>, stop: boolean): void {
    const link = sharedLink(this.panes.find((p) => p.paneId === m.id));
    if (!link) return this.say(notShared, true);
    if (!stop) return copyToClipboard(link), this.say("Copied the shared-session link.");
    m.find = undefined;
    this.mode = {
      k: "confirm",
      text: stopSharingAsk,
      back: m,
      run: async () => {
        if (await this.run(() => stopSharing(this.api, m.id))) this.say("Stopped sharing.");
        await this.poll();
      },
    };
  }

  private askClear(m: Extract<Mode, { k: "pane" }>): void {
    m.find = undefined;
    this.mode = {
      k: "confirm",
      text: clearAsk,
      back: m,
      run: async () => {
        if (await this.run(() => clearPane(this.api, m.id))) this.say("Cleared the screen.");
        await this.peek();
      },
    };
  }

  private askRelaunch(m: Extract<Mode, { k: "pane" }>, how: (typeof RELAUNCH_KEYS)[string]): void {
    const r = relaunchAsk(m.id, this.paneAgent(m.id), how);
    if ("refuse" in r) return this.say(r.refuse, true);
    m.find = undefined;
    this.mode = {
      k: "confirm",
      text: r.ask,
      back: m,
      run: async () => {
        const done = await this.run(async () => (await relaunchPane(this.api, m.id, how), true));
        if (done) this.say("Done: the agent is starting again."), await this.peek();
      },
    };
  }

  private askCompact(m: Extract<Mode, { k: "pane" }>): void {
    if (!compactAgent(this.paneAgent(m.id))) return this.say("Only an omp, Claude Code or agy pane can compact its context.", true);
    if (this.compactFor === m.id) return this.say(compactWaiting, true);
    m.find = undefined;
    this.mode = { k: "confirm", text: compactAsk, back: m, run: () => this.compactNow(m) };
  }

  /** Confirmed: a busy agent is waited out in the background, so the pane stays usable meanwhile. */
  private async compactNow(m: Extract<Mode, { k: "pane" }>): Promise<void> {
    this.compactFor = m.id;
    const left = () => this.mode.k !== "pane" || this.mode.id !== m.id;
    let told = false;
    const end = await this.run(() => compactPane(this.api, m.id, { stopped: left, onWaiting: () => told || ((told = true), this.say(compactWaiting)) }));
    this.compactFor = null;
    if (end === "done") this.say("Compacting the context.");
    else if (end === "gave up") this.say("The agent stayed busy for 10 minutes: press C again when it is idle.", true);
    else if (end === "stopped") this.say("Left the pane: the context was not compacted.", true);
    if (!left()) await this.peek();
  }

  private openLater(m: Extract<Mode, { k: "pane" }>, text = "", when = ""): void {
    m.find = undefined;
    const later = startLater(text, when);
    m.later = later;
    void this.api.get<PaneAccount>(`/api/panes/${encodeURIComponent(m.id)}/account`).then((acc) => {
      const resets = futureResets(acc?.windows);
      if (resets.length > 0 && m.later === later) {
        later.resets = resets;
        this.redraw();
      }
    }, () => {});
  }

  /** Scroll to the match being looked at, mid-screen, so the row it is on is in view. */
  private scrollToHit(m: Extract<Mode, { k: "pane" }>, hit: { row: number } | undefined): void {
    if (hit) m.from = Math.max(0, hit.row - Math.floor(Math.max(1, this.size().h - 6) / 2));
  }

  /** A new query starts at its last match, where the newest output is, as the phone's find bar does. */
  private findText(m: Extract<Mode, { k: "pane" }>, text: string): void {
    const find = m.find;
    if (!find) return;
    find.query = text;
    find.index = -1;
    this.scrollToHit(m, hitAt(findHits(m.lines, text), -1));
  }

  /** `n` and `N`: the next and previous match, wrapping around, with the screen scrolled to it. */
  private stepFind(m: Extract<Mode, { k: "pane" }>, by: 1 | -1): void {
    const find = m.find;
    if (!find) return;
    const hits = findHits(m.lines, find.query);
    if (hits.length === 0) return this.say("No match on this screen.", true);
    const at = hitAt(hits, find.index);
    const from = at ? hits.indexOf(at) : hits.length - 1;
    find.index = (from + by + hits.length) % hits.length;
    this.scrollToHit(m, hitAt(hits, find.index));
    this.redraw();
  }

  /** The message for later, then its time: the server sends it once that has come and the agent is idle. */
  private async laterKey(m: Extract<Mode, { k: "pane" }>, later: Later, k: string): Promise<void> {
    const step = laterKey(later, k);
    if (step === "typing") return;
    if (step === "bad") return this.say(later.resets?.length ? "Not a time: use 30m, 2h, 09:30, reset 5h or Enter." : "Not a time: use 30m, 2h, 09:30 or Enter.", true);
    m.later = undefined;
    if (step === "cancel") return;
    const queued = await this.run(() => this.api.post(`/api/panes/${encodeURIComponent(m.id)}/queue`, { text: step.text, ...(step.at !== undefined && { at: step.at }) }));
    if (queued) this.say(step.at === undefined ? "Queued: sent when the agent is idle." : `Queued for ${new Date(step.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`);
  }
}
