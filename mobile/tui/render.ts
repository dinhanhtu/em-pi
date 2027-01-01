// The text client's screens as lines, from the app's state.

import { changedRows } from "../web/src/explorerLogic.ts";
import type { App } from "./app.ts";
import { okAllHint } from "./ack-all.ts";
import { activityRows, folderStrips, gateStrips } from "./activity.ts";
import { inboxCount } from "../web/src/routineLogic.ts";
import { untilLabel } from "../web/src/autopilotBanner.ts";
import { clip } from "./term.ts";
import { logHint, logLines } from "./git-log.ts";
import { docLines, docsHead, docsLines } from "./git-docs.ts";
import { branchesHead, branchesHint, branchLines } from "./git-branches.ts";
import { findHits, hitAt, markRow } from "./find.ts";
import { settingsHint, settingsLines } from "./alert-settings.ts";
import { planHint, planLines } from "./monitor-plan.ts";
import { linePaneHint, linePaneLines } from "./plan-pane.ts";
import { scopeHint, scopeLines } from "./plan-scope.ts";
import { inputRows } from "./input-box.ts";
import { editHint, editRows } from "./edit-rows.ts";
import { atRows } from "./at-projects.ts";
import { newEdit } from "./line-edit.ts";
import { laterPrompt } from "./later.ts";
import { compactAgent } from "./compact.ts";
import { modelAgent, modelPrompt } from "./model.ts";
import { modelOptionsRow } from "./model-complete.ts";
import { bulkPrompt } from "./bulk-model.ts";
import { openHint, openPrompt } from "./open-agent.ts";
import { snippetHint, snippetPrompt, snipNewHint, snipNewPrompt } from "./snippets.ts";
import { attachHint, attachPrompt } from "./attach.ts";
import { canResume } from "./resume-read.ts";
import { afterSendHint } from "./after-send.ts";
import { pinPrompt } from "./pin.ts";
import { approvalLines } from "./approval.ts";
import { badgeNote } from "./console-badge.ts";
import { relaunchHint } from "./relaunch.ts";
import { sharedLink } from "./share.ts";
import { NAME_HINT } from "./rename.ts";
import { askHint, askLines } from "./ask.ts";
import { changedHint, changedLines } from "./explorer-changed.ts";
import { explorerFileLines, explorerFileMeta, explorerHeading, explorerLines, explorerRows } from "./explorer.ts";
import { findHint, findLines } from "./explorer-find.ts";
import { newestHint, newestLines } from "./explorer-newest.ts";
import { keysHint } from "./pane-keys.ts";
import { searchHint, searchLines } from "./content-search.ts";
import { routeHint, routeLines } from "./route.ts";
import { projectsLines } from "./projects.ts";
import { consoleHint, consoleLines, pickLines } from "./console.ts";
import { queuedLines } from "./queued.ts";
import { stewardLines } from "./steward.ts";
import { switchFor, switchLines } from "./agent-switch.ts";
import { holdLines } from "./routine-hold.ts";
import { routineSpendLines } from "./routine-spend.ts";
import { issueAt, monitorLines, projectLines } from "./monitor.ts";
import { taskHead, taskLines } from "./tasks.ts";
import { subAgentLines } from "./subagents.ts";
import { imageLines } from "./pane-images.ts";
import { viHint, viLines } from "./vi.ts";
import { statusLines } from "./task-status.ts";
import { offerRows, recapRows } from "./offer-rows.ts";
import { otherWaitingRow } from "./other-waiting.ts";
import { selectedRange, stripAnsi, visualHint } from "./visual.ts";
import { toastRows } from "./toast-rows.ts";
import { projectNote } from "./project-filter.ts";
import { alertLines, alertsHint } from "./alerts.ts";
import { breakdownHint, breakdownLines } from "./breakdown.ts";
import { compactionLines, compactionsHint } from "./compactions.ts";
import { deviceLines, devicesHint } from "./devices.ts";
import { foldersHint, foldersLines } from "./project-folders.ts";
import { JUMP_HINT, jumpPrompt } from "./jump-time.ts";
import { noticeLines, noticesHint, noticesLine } from "./os-notices.ts";
import { noteRows, taskDetailLines } from "./task-detail.ts";
import { pinLines, pinsHint } from "./pins.ts";
import { PANE_BACKEND_NOTICE } from "./pane-backend.ts";
import { snoozeNotice } from "./snooze.ts";
import { routineNames } from "./routine-filter.ts";
import { routineFileLines } from "./routine-file.ts";
import { optionLines, optionsHint } from "./routine-options.ts";
import { hintRows } from "./hint-rows.ts";
import { formatHints, PALETTE, paintRow, roundBox, t } from "./theme.ts";
import { flagMarks } from "./pane-flags.ts";
import { statusNote } from "./pane-status.ts";
import { gateForm, headerLines, inboxItems, listedSessions, liveRuns, paneItems, scrollSlice, sessionItems, statsItems, transcriptLines, windowStart } from "./views.ts";

/** The rows of a message being typed, with the cursor after the last one. */
const typedLines = (rows: string[], w: number): string[] =>
  rows.map((r, i) => paintRow(`${t.cyan(r.slice(0, 1))}${t.fg(r.slice(1))}${i === rows.length - 1 ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium));

/** `spare`: rows the hints took beyond the one the layout reserves, so the body is laid out short of them from the start. */
export function renderApp(app: App, spare = 0): string[] {
  const { w, h } = app.size();
  const m = app.mode;
  const badges = { panes: app.panes.filter((p) => p.agent && p.status === "attention").length, inbox: inboxCount(app.gates.length, app.runs, 0, Date.now(), app.noticeUnread), sessions: 0, stats: 0, monitor: 0, tasks: 0 };
  const notices = [
    app.autopilotUntil ? `⚡ Autopilot on until ${untilLabel(app.autopilotUntil, Date.now())} (A to turn off)` : "",
    app.snoozeUntil ? `☾ ${snoozeNotice(app.snoozeUntil)}` : "",
    app.inProcessPanes ? PANE_BACKEND_NOTICE : "",
    app.systemLow,
  ].filter(Boolean);
  const ap = notices.length ? notices.join("  ") : null;
  const body = Math.max(3, h - 4 - spare);
  const scroll = "from" in m ? { from: m.from, at: (m as { at?: number }).at } : null;
  let lines: string[];
  let hint = "↑↓ move · Enter open · n new routine · Tab switch · r refresh · A autopilot · R route · z snooze · D devices · W alert settings · N PC notices · ~ console · q quit";
  if (m.k === "pane") {
    const ask = m.approval?.shown ? approvalLines(m.approval.shown, w) : m.ask ? askLines(m.ask, w) : [];
    const offer = app.suggestedFor(m.id); // the agent's own next message, one key away
    const pane = app.panes.find((p) => p.paneId === m.id);
    const recap = pane && !pane.busy && pane.recap ? recapRows(pane.recap, w) : [];
    const offered = offer ? offerRows(offer, w) : [];
    const find = m.find; // searching the captured screen, as the phone's find bar does
    const hits = find ? findHits(m.lines, find.query) : [];
    const hit = find ? hitAt(hits, find.index) : undefined;
    const typed = m.typing !== null && !m.later ? editRows(m.typing, m.ed ?? newEdit(m.typing), w) : [];
    const tones = m.typing !== null ? app.wordingRows(m, w) : null;
    const at = m.typing !== null && !tones ? atRows(app.atOffer(m), w) : [];
    const waiting = app.waitingElsewhere(m.id);
    // The banner takes a row the screen gives up, as the box under it does.
    const picks = m.model?.options?.length ? paintRow(t.muted(modelOptionsRow(m.model.options)), w, PALETTE.darkTitanium) : null;
    const box = (m.later || m.model || m.open || m.pin || m.naming || m.attach || m.snip || m.snipNew ? 1 : m.typing !== null ? typed.length + (tones ? tones.rows.length : 0) + at.length : find ? 1 : 0) + (waiting ? 1 : 0) + (picks ? 1 : 0);
    const win = scrollSlice(m.lines, m.from, Math.max(1, body - (1 + box + recap.length + offered.length) - ask.length));
    m.from = win.from;
    m.at = win.start;
    const head = paintRow(
      `${t.blue("▎")} ${t.bold(m.title)}${statusNote(app.panes.find((p) => p.paneId === m.id))}${flagMarks(app.panes.find((p) => p.paneId === m.id)) ? ` ${t.yellow(`· ${flagMarks(app.panes.find((p) => p.paneId === m.id))}`)}` : ""}${m.from < Number.MAX_SAFE_INTEGER ? ` ${t.orange("· scrolled (G bottom)")}` : ""}${badgeNote(m.consoleBadge) ? ` ${t.orange(`· ${badgeNote(m.consoleBadge)}`)}` : ""}`,
      w,
      PALETTE.brushedTitanium,
    );
    const selRange = m.visual ? selectedRange(m.visual) : null;
    const rows = win.rows.map((l, i) => {
      const rowIdx = win.start + i;
      if (selRange && rowIdx >= selRange[0] && rowIdx <= selRange[1]) {
        const bg = rowIdx === m.visual!.cursor ? "\x1b[1;7m" : "\x1b[7m";
        return `${bg}${clip(stripAnsi(l), w)}\x1b[0m`;
      }
      return `${clip(find ? markRow(l, find.query, hit?.row === rowIdx ? hit.at : -1) : l, w)}\x1b[0m`; // colour the agent drew must not run into the next row
    });
    lines = [head, ...(waiting ? [otherWaitingRow(waiting, w)] : []), ...rows, ...ask];
    lines.push(...recap, ...offered);
    if (m.later) lines.push(paintRow(`${t.cyan(laterPrompt(m.later))}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    else if (m.model) lines.push(...(picks ? [picks] : []), paintRow(`${t.cyan(modelPrompt(m.model))}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    else if (m.open) lines.push(paintRow(`${t.cyan(openPrompt(m.open))}${m.open.agent ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium));
    else if (m.pin) lines.push(paintRow(t.cyan(pinPrompt(m.pin)), w, PALETTE.darkTitanium));
    else if (m.naming) lines.push(paintRow(`${t.cyan(`Name: ${m.naming.text}`)}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    else if (m.attach) lines.push(paintRow(`${t.cyan(attachPrompt(m.attach))}${m.attach.recent ? "" : t.cyan("▌")}`, w, PALETTE.darkTitanium));
    else if (m.snipNew) lines.push(paintRow(`${t.cyan(snipNewPrompt(m.snipNew))}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    else if (m.snip) lines.push(paintRow(t.cyan(snippetPrompt(m.snip)), w, PALETTE.darkTitanium));
    else if (m.typing !== null) lines.push(...typed.map((r) => paintRow(r, w, PALETTE.darkTitanium)), ...(tones ? tones.rows.map((r) => paintRow(t.cyan(r), w, PALETTE.darkTitanium)) : []), ...at.map((r) => paintRow(t.cyan(r), w, PALETTE.darkTitanium)));
    else if (find) {
      const count = !find.query ? "" : hits.length ? t.muted(` ${hits.indexOf(hit!) + 1}/${hits.length}`) : t.red(" no match");
      lines.push(paintRow(`${t.cyan("/")} ${t.fg(find.query)}${find.typing ? t.cyan("▌") : ""}${count}`, w, PALETTE.darkTitanium));
    }
    const answer = m.approval?.shown ? `1-${Math.min(9, m.approval.shown.options.length)} answer · ` : m.ask ? askHint(m.ask) : "";
    const hintForFind = find ? (find.typing ? "type to find · Enter keep · Esc close" : "n next · N previous · / edit · Esc close") : "";
    hint = m.open ? openHint(m.open) : m.naming ? NAME_HINT : m.keys
      ? keysHint
      : m.visual
        ? visualHint
        : find
          ? hintForFind
          : m.later
            ? "Enter next · Esc cancel"
            : m.attach
              ? attachHint(m.attach)
              : m.model || m.pin
              ? m.pin ? "↑↓ choose · Enter pin · Esc cancel" : "Tab finish the name · Enter change · Esc cancel"
              : m.typing !== null
                ? tones ? tones.hint : app.modeChip(m.id) + editHint(m.ed ?? newEdit(m.typing))
                : m.ask?.typing != null
                  ? answer.replace(/ · $/, "")
                  : `${answer}↑↓/^U/^D scroll · i type · V copy · b git · f files · / find${sharedLink(app.panes.find((p) => p.paneId === m.id)) ? " · H share link · Z stop sharing" : ""}${app.otherOffer(m.id) ? " · S next offer" : ""}${app.otherPane(m.id) ? " · [ ] other pane" : ""}${app.paneAgent(m.id) ? " · T transcript · I images · d Vietnamese" : ""} · a attach · K keys · ~ console · l later${modelAgent(app.paneAgent(m.id)) ? " · M model" : ""}${compactAgent(app.paneAgent(m.id)) ? " · C compact" : ""}${app.paneAgent(m.id) === "omp" ? " · P account · D which account" : ""} · L clear${relaunchHint(m.id)} · p pin · E name · W notify · X close · ; saved · Q queued · w steward · e/x Ent/Esc · c ^C · t Tab · y/n · r · q back`;
  } else if (m.k === "agent") {
    lines = roundBox(switchLines(m), Math.min(w, 64), "Switch Agent", PALETTE.orange, PALETTE.darkTitanium);
    hint = "\u2191\u2193 choose \u00b7 Enter retry with it \u00b7 Esc back";
  } else if (m.k === "route") {
    const head = paintRow(`${t.green("▎")} ${t.bold("Route")} ${t.muted("· paneless message")}`, w, PALETTE.brushedTitanium);
    const typed = m.typed !== null ? inputRows(m.typed, w) : [];
    lines = [head, ...routeLines(m, w), ...typedLines(typed, w)];
    hint = m.busy ? "Routing…" : routeHint(m);
  } else if (m.k === "search") {
    lines = searchLines(m, body, w);
    hint = searchHint(m);
  } else if (m.k === "pins") {
    lines = pinLines(m, body, w);
    hint = pinsHint(m);
  } else if (m.k === "alerts") {
    lines = alertLines(m, body, w);
    hint = alertsHint(m);
  } else if (m.k === "task") {
    const typed = m.note !== null ? noteRows(m.note, w) : [];
    const win = scrollSlice(m.task ? taskDetailLines(m.task, w) : [], m.from, Math.max(1, body - 1 - typed.length));
    m.from = win.from;
    m.at = win.start;
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted(m.task?.status ?? "")}`, w, PALETTE.brushedTitanium), ...win.rows, ...typedLines(typed, w)];
    hint = m.note !== null ? "Enter add the note · Esc cancel" : "↑↓ PgUp/PgDn scroll · g/G top/bottom · n add a note · s set the status · r read again · q back";
  } else if (m.k === "taskStatus") {
    lines = roundBox(statusLines(m), Math.min(w, 44), "Set Status", PALETTE.orange, PALETTE.darkTitanium);
    hint = "\u2191\u2193 or 1-5 choose \u00b7 Enter set it \u00b7 Esc back";
  } else if (m.k === "subagents") {
    lines = roundBox(subAgentLines(m), Math.min(w, 90), `Sub-agents · ${m.title}`, PALETTE.orange, PALETTE.darkTitanium);
    hint = "\u2191\u2193 choose \u00b7 Enter read it \u00b7 Esc back";
  } else if (m.k === "vi") {
    const win = scrollSlice(viLines(m.text, w), m.from, Math.max(1, body - 1));
    m.from = win.from;
    m.at = win.start;
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted("in Vietnamese")}`, w, PALETTE.brushedTitanium), ...win.rows];
    hint = viHint;
  } else if (m.k === "images") {
    lines = roundBox(imageLines(m), Math.min(w, 90), `Pictures · ${m.title}`, PALETTE.orange, PALETTE.darkTitanium);
    hint = "↑↓ choose · Enter save it and copy its path · Esc back";
  } else if (m.k === "folders") {
    lines = foldersLines(m, body, w);
    hint = foldersHint(m);
  } else if (m.k === "pcNotices") {
    lines = noticeLines(m, body, w);
    hint = noticesHint(m);
  } else if (m.k === "plan" && m.linePane) {
    lines = linePaneLines(m.linePane, body, w);
    hint = linePaneHint;
  } else if (m.k === "plan" && m.scope) {
    lines = scopeLines(m.scope, body, w);
    hint = scopeHint;
  } else if (m.k === "plan") {
    const win = scrollSlice(planLines(m, w), m.from, body);
    (m.from = win.from), (m.at = win.start);
    lines = win.rows;
    hint = planHint(m);
  } else if (m.k === "settings") {
    lines = settingsLines(m, w);
    hint = settingsHint(m);
  } else if (m.k === "compactions") {
    const win = scrollSlice(compactionLines(m, w), m.from, body);
    (m.from = win.from), (m.at = win.start);
    lines = win.rows;
    hint = compactionsHint;
  } else if (m.k === "breakdown") {
    const win = scrollSlice(breakdownLines(m, w), m.from, body);
    (m.from = win.from), (m.at = win.start);
    lines = win.rows;
    hint = breakdownHint;
  } else if (m.k === "devices") {
    lines = deviceLines(m, body, w, Date.now(), app.panes);
    hint = devicesHint(m);
  } else if (m.k === "console") {
    const head = paintRow(`${t.green("▎")} ${t.bold("Console")}${m.project ? ` ${t.muted(`· ${m.project}`)}` : ""}`, w, PALETTE.brushedTitanium);
    if (m.pick) lines = [head, ...pickLines(m, body - 1, w)];
    else {
      const typed = m.typed !== null ? inputRows(m.typed, w) : [];
      const strips = folderStrips(app.panes, m.cwd, false, w).slice(0, Math.floor(body / 3)); // the log keeps most of the screen
      const win = scrollSlice(consoleLines(m, w), m.from, Math.max(1, body - 1 - strips.length - typed.length));
      m.from = win.from;
      m.at = win.start;
      lines = [head, ...strips, ...win.rows, ...typedLines(typed, w)];
    }
    hint = consoleHint(m);
  } else if (m.k === "projects") {
    lines = projectsLines(m, body, w);
    hint = m.note !== null ? (m.busy ? "Sending…" : "Enter send · Esc cancel") : m.busy ? "Opening…" : m.detail ? "1-9 open a pane or session · Enter new shell here · Esc back" : "type to filter · ↑↓ choose · → panes and git · Tab what starts · ^O open now · N note · Enter open · Esc back";
  } else if (m.k === "steward") {
    const win = scrollSlice(stewardLines(m, w, m.id === null), m.from, body - (m.asking || m.naming ? 2 : 1));
    m.from = win.from;
    m.at = win.start;
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted("· steward")}`, w, PALETTE.brushedTitanium), ...win.rows.map((r) => t.soft(r))];
    if (m.asking) lines.push(paintRow(`${t.cyan(`Ask the steward: ${m.asking.text}`)}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    if (m.naming) lines.push(paintRow(`${t.cyan(`Name: ${m.naming.text}`)}${t.cyan("▌")}`, w, PALETTE.darkTitanium));
    const nameKey = m.id === null ? "" : " · n name it";
    hint = m.naming ? "type a name · Enter save · empty clears · Esc cancel" : m.asking ? "Enter ask · Esc cancel" : m.sends.length || m.opens.length ? `↑↓ scroll · 1-9 ${m.sends.length ? "send what it proposes" : ""}${m.sends.length && m.opens.length ? " or " : ""}${m.opens.length ? "open a project" : ""} · a ask${nameKey} · Esc back` : `↑↓ scroll · a ask a question${nameKey} · Esc back`;
  } else if (m.k === "queued") {
    const raw = queuedLines(m.items, m.sel, w);
    const styled = m.items.length
      ? raw.map((l, i) => (i === m.sel ? paintRow(t.cyan(l), w, PALETTE.selectedBg) : t.soft(l)))
      : raw.map((l) => t.muted(l));
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted("· waiting to be sent")}`, w, PALETTE.brushedTitanium), ...styled];
    hint = "↑↓ choose · e edit · x take back out · Esc back";
  } else if (m.k === "read") {
    const typed = m.typing != null ? editRows(m.typing, m.ed ?? newEdit(m.typing), w) : m.jump ? inputRows(jumpPrompt(m.jump), w).map((r, i, all) => (i === all.length - 1 ? `${r}▌` : r)) : [];
    const tones = m.typing != null ? app.wordingRows(m, w) : null;
    const at = m.typing != null && !tones ? atRows(app.atOffer(m), w) : [];
    const win = scrollSlice(transcriptLines(m.entries, w), m.from, body - 1 - typed.length - (tones ? tones.rows.length : 0) - at.length);
    m.from = win.from;
    m.at = win.start;
    const openHere = m.back ? undefined : app.openSessions.get(m.id); // a pane's own transcript needs no way back to it
    const head = paintRow(
      `${t.purple("▎")} ${t.bold(m.title)}${openHere ? ` ${t.green(`· open ${openHere.label}`)}` : ""}`,
      w,
      PALETTE.brushedTitanium,
    );
    lines = [head, ...win.rows, ...typed.map((r) => paintRow(r, w, PALETTE.darkTitanium)), ...(tones ? tones.rows.map((r) => paintRow(t.cyan(r), w, PALETTE.darkTitanium)) : []), ...at.map((r) => paintRow(t.cyan(r), w, PALETTE.darkTitanium))];
    hint = m.jump ? JUMP_HINT : m.typing != null
      ? tones ? tones.hint : editHint(m.ed ?? newEdit(m.typing))
      : `↑↓ PgUp/PgDn scroll · g/G top/bottom${m.cursor !== null ? " · o older" : ""}${openHere ? " · p open pane" : ""}${canResume(m.back) && !openHere ? " · R resume" : ""} · t jump to a time · s sub-agents · y copy all · r run a code block${m.back?.k === "pane" ? " · i type · h hand over" : ""} · q back`;
  } else if (m.k === "git") {
    const filtering = !!m.filtering;
    const filter = m.filter ?? "";
    const bar = filtering || filter !== "";
    const typed = m.msg !== undefined ? inputRows(`commit message: ${m.msg}`, w) : [];
    const view = Math.max(1, body - 1 - (bar ? 1 : 0) - typed.length);
    const win = scrollSlice(app.gitText(m), m.from, view);
    m.from = win.from;
    m.at = win.start;
    const at = app.gitPicks(m)[m.sel]?.line;
    const rows = win.rows.map((l, i) => (win.start + i === at ? paintRow(l, w, PALETTE.selectedBg) : l));
    lines = [
      paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted("· git")}`, w, PALETTE.brushedTitanium),
      ...(bar ? [paintRow(`${t.cyan("/")} ${t.fg(filter)}${filtering ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium)] : []),
      ...rows.slice(0, view),
      ...typedLines(typed, w),
    ];
    hint = m.msg !== undefined
      ? "Enter commit the staged files · Tab finish from earlier subjects · Esc cancel"
      : filtering
        ? "type to filter · Enter keep · Esc clear"
        : `${at === undefined ? "↑↓ PgUp/PgDn scroll" : "↑↓ Enter diff · s/a/u stage"} · /${filter ? " edit filter · Esc clear" : " filter"} · c commit · r read again · q back · l log · d docs · B branches · p/P/f sync`;
  } else if (m.k === "docs") {
    const doc = m.doc;
    const win = doc ? scrollSlice(docLines(doc, w), doc.from, body - 1) : null;
    if (doc && win) {
      doc.from = win.from;
      doc.at = win.start;
    }
    lines = [docsHead(m.title, m, w), ...(win ? win.rows : docsLines(m, body - 1, w))];
    hint = doc ? "↑↓ PgUp/PgDn scroll · g/G top/bottom · r read again · q back" : `${m.docs.length ? "↑↓ choose · Enter read · " : ""}r read again · q back`;
  } else if (m.k === "branches") {
    const typed = m.name !== null ? inputRows(`new branch: ${m.name}`, w) : [];
    lines = [branchesHead(m.title, m, w), ...branchLines(m, body - 1 - typed.length, w), ...typedLines(typed, w)];
    hint = branchesHint(m);
  } else if (m.k === "gitlog") {
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted("· history")}`, w, PALETTE.brushedTitanium), ...logLines(m, body - 1, w)];
    hint = logHint(m);
  } else if (m.k === "commit") {
    const all = app.commitText(m);
    const win = scrollSlice(all.lines, m.from, body - 1);
    m.from = win.from;
    m.at = win.start;
    const at = all.picks[m.sel];
    const rows = win.rows.map((l, i) => (win.start + i === at ? paintRow(l, w, PALETTE.selectedBg) : l));
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.title)} ${t.muted(`· ${m.commit.short}`)}`, w, PALETTE.brushedTitanium), ...rows];
    hint = `${at === undefined ? "↑↓ PgUp/PgDn scroll" : "↑↓ choose · Enter diff"} · g/G top/bottom · q back`;
  } else if (m.k === "diff") {
    const win = scrollSlice(app.diffText(m), m.from, body - 1);
    m.from = win.from;
    m.at = win.start;
    const kind = m.commit ? `· ${m.commit.slice(0, 7)}` : m.staged ? "· staged" : "· changes";
    lines = [paintRow(`${t.blue("▎")} ${t.bold(m.path)} ${t.muted(kind)}`, w, PALETTE.brushedTitanium), ...win.rows];
    hint = "↑↓ PgUp/PgDn scroll · g/G top/bottom · r read again · q back";
  } else if (m.k === "explorer") {
    const file = m.file;
    if (file) {
      const win = scrollSlice(explorerFileLines(file, w), file.from, body - 1);
      file.from = win.from;
      file.at = win.start;
      lines = [paintRow(`${t.blue("▎")} ${t.bold(file.path)} ${t.muted(explorerFileMeta(file))}`, w, PALETTE.brushedTitanium), ...win.rows];
      hint = file.binary ? "y path · L link · r read again · q back" : `↑↓ PgUp/PgDn scroll · g/G top/bottom · t ${file.tail ? "start" : "end"} · y path · L link · r read again · q back`;
    } else if (m.newest || m.find) {
      const s = (m.newest ?? m.find)!;
      const all = m.newest ? newestLines(m.newest, w) : findLines(m.find!, w);
      const bar = s.word !== null || s.q !== "";
      const view = Math.max(1, body - 1 - (bar ? 1 : 0));
      const start = windowStart(s.sel, all.length, view, 1);
      const rows = all.slice(start, start + view).map((l, i) => (s.files.length > 0 && start + i === s.sel ? paintRow(t.cyan(l), w, PALETTE.selectedBg) : l));
      lines = [
        paintRow(`${t.blue("▎")} ${t.bold(m.newest ? "Newest" : "Find")} ${t.muted(`${m.title} · ${m.rootName}`)}`, w, PALETTE.brushedTitanium),
        ...(bar ? [paintRow(`${t.cyan("/")} ${t.fg(s.word ?? s.q)}${s.word !== null ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium)] : []),
        ...rows,
      ];
      hint = m.newest ? newestHint(m.newest) : findHint(m.find!);
    } else if (m.changedList) {
      const all = changedLines(m.changedList, w);
      const view = Math.max(1, body - 1);
      const count = changedRows(m.changedList.paths).rows.length;
      const start = windowStart(m.changedList.sel, all.length, view, 1);
      const rows = all.slice(start, start + view).map((l, i) => (count > 0 && start + i === m.changedList!.sel ? paintRow(t.cyan(l), w, PALETTE.selectedBg) : l));
      lines = [
        paintRow(`${t.blue("▎")} ${t.bold(`Changed (${m.changedList.paths.length})`)} ${t.muted(`${m.title} · ${m.rootName}`)}`, w, PALETTE.brushedTitanium),
        ...rows,
      ];
      hint = changedHint(m.changedList);
    } else {
      const bar = m.filtering || m.filter !== "";
      const all = explorerLines(m, w);
      const pane = app.panes.find((p) => p.paneId === m.id);
      const strip = pane ? activityRows(pane, false, w).slice(0, Math.floor(body / 3)) : []; // the list keeps most of the screen
      const view = Math.max(1, body - 1 - (bar ? 1 : 0) - strip.length);
      const start = windowStart(m.sel, all.length, view, 1);
      const selectable = explorerRows(m).length;
      const rows = all.slice(start, start + view).map((l, i) => (selectable > 0 && start + i === m.sel ? paintRow(t.cyan(l), w, PALETTE.selectedBg) : l));
      const order = m.order ?? "name";
      const head = `${m.title} · ${explorerHeading(m)}${order !== "name" ? ` · by ${order}` : ""}${m.truncated ? ` · first ${m.entries.length}` : ""}`;
      lines = [
        paintRow(`${t.blue("▎")} ${t.bold("Explorer")} ${t.muted(head)}`, w, PALETTE.brushedTitanium),
        ...strip,
        ...(bar ? [paintRow(`${t.cyan("/")} ${t.fg(m.filter)}${m.filtering ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium)] : []),
        ...rows,
      ];
      hint = m.filtering
        ? "type to filter · Enter open · Esc clear"
        : `↑↓ choose · Enter open · u up · /${m.filter ? " edit filter" : " filter"}${m.filter ? " · Esc clear" : ""}${m.changed.length > 0 ? ` · c changed (${m.changed.length})` : ""} · o sort (${order}) · n newest · s find · y path · L link · r read again · q back`;
    }
  } else if (m.k === "flow") {
    const win = scrollSlice(app.flowText(m.routine), m.from, body - 1);
    m.from = win.from;
    m.at = win.start;
    lines = win.rows;
    hint = "↑↓ PgUp/PgDn scroll · h history · o output · p pane · v file · O options · q back";
  } else if (m.k === "options") {
    const options = app.known.find((r) => r.name === m.routine)?.options ?? [];
    lines = optionLines(m, options, w);
    hint = optionsHint(options);
  } else if (m.k === "routineFile") {
    const win = scrollSlice(routineFileLines(m, w), m.from, body - 1);
    m.from = win.from;
    m.at = win.start;
    lines = win.rows;
    hint = `↑↓ PgUp/PgDn scroll · g/G top/bottom · e edit · d describe a change · w ${m.create ? "create it" : "save"} · q back${m.create ? "" : " to the flow"}`;
  } else if (m.k === "history") {
    lines = app.historyText(m).slice(0, body);
    hint = "↑↓ choose · Enter/o output · f flow · p pane · q back";
  } else if (m.k === "output") {
    const win = scrollSlice(app.outputText(m), m.from, body - 1);
    m.from = win.from;
    m.at = win.start;
    lines = win.rows;
    hint = `↑↓ PgUp/PgDn scroll · m ${m.md ? "raw" : "markdown"} · p pane · f flow · q back`;
  } else if (m.k === "gate") {
    lines = gateForm(m.form.gate, m.form.cursor, m.form.picked, m.form.typed, w, m.form.git);
    hint = m.form.gate.input === "text" ? "type · Enter send · Esc back" : `↑↓ move · Space ${m.form.gate.multi ? "tick" : "choose"} · Enter send${m.form.git?.files.length ? " · 1-9 a file's change" : ""} · Esc back`;
  } else if (m.k === "confirm") {
    lines = roundBox([t.fg(m.text), "", t.muted("Press y to confirm, n or Esc to cancel.")], Math.min(w, 68), "Confirm", PALETTE.orange, PALETTE.darkTitanium);
  } else if (app.tab === "panes") {
    lines = paneItems(app.panes, app.sel.panes, body, w, app.showAll, app.filter.panes, app.project, app.narrow);
    hint = `↵ open${app.selectedOffer() ? " · s send" : ""}${app.anyOffer() ? " · S next offer" : ""}${app.anyWaiting() ? " · u next waiting" : ""} · R route · t steward · o new · p pin · n name · w watch · M model · X close · ${app.showAll ? "a agents" : "a all"} · / find${app.chips().length > 1 || projectNote(app.chips(), app.project) ? " · [ ] project" : ""} · f narrow${app.filter.panes || app.project || app.narrow ? " · Esc clear" : ""} · q quit`;
  } else if (app.tab === "inbox") {
    const pc = noticesLine(app.noticeUnread);
    const r = liveRuns(app.runs)[app.sel.inbox - app.gates.length];
    const hold = holdLines(r, app.known, w);
    lines = [...inboxItems(app.gates, app.runs, app.sel.inbox, body - pc.length - hold.length, w, (n) => app.spendLabel(n), (g, on) => gateStrips(g, app.known, app.panes, on, w)), ...hold, ...pc];
    const ok = okAllHint(app.gates);
    if (r) hint = `↑↓ move · Enter ${r.status === "failed" ? "retry" : "stop"}${switchFor(r, app.known) ? " · a other agent" : ""} · f flow · h history · P pause${ok} · n new routine · F project folders · Tab switch · r refresh · A autopilot · q quit`;
    else if (ok) hint = `↑↓ move · Enter open${ok} · n new routine · F project folders · Tab switch · r refresh · A autopilot · q quit`;
  } else if (app.tab === "stats") {
    lines = [...statsItems(app.stats, app.range, w), ...routineSpendLines(app.routineSpend, w)];
    hint = "[ ] change the range · b models and projects · c compaction log · r refresh · Tab switch · q quit";
  } else if (app.tab === "tasks") {
    lines = [...taskHead(app.taskList, app.taskStatus, app.taskProject), ...taskLines(app.taskList, app.sel.tasks, Math.max(3, body - 2), w, app.panes)];
    hint = `↑↓ move${app.taskList?.tasks.length ? " · Enter send to an agent · v read the task · s set its status" : ""} · [ ] status · p project · r refresh · Tab switch · q quit`;
  } else if (app.tab === "monitor") {
    const projects = projectLines(app.monitor, app.panes, w);
    lines = [...monitorLines(app.monitor, app.sel.monitor, Math.max(6, body - projects.length), w), ...projects];
    hint = `↑↓ move${issueAt(app.monitor, app.sel.monitor)?.paneId ? " · Enter open the pane" : ""} · P the plan · ! alerts · r refresh · Tab switch · q quit`;
  } else {
    lines = sessionItems(app.sessions, app.sel.sessions, body, w, app.filter.sessions, app.openSessions, app.panes);
    const cur = app.sessions.length ? listedSessions(app.sessions, app.filter.sessions)[app.sel.sessions] : undefined;
    const openCur = cur ? app.openSessions.get(cur.id) : undefined;
    hint = `↑↓ read${openCur ? " · p pane" : ""} · h hand over · R resume · f search inside · P pinned · / filter${app.filter.sessions ? " · Esc clear" : ""} · r refresh · q quit`;
  }
  const activeFilter = m.k === "list" && (app.tab === "panes" || app.tab === "sessions") ? app.filter[app.tab] : "";
  if (m.k === "list" && app.filtering && (app.tab === "panes" || app.tab === "sessions")) hint = "type to filter · Enter keep · Esc clear";
  if (m.k === "list" && app.renaming) hint = "type a name · Enter save · empty clears · Esc cancel";
  if (m.k === "list" && app.bulkModel) hint = "type a model · Tab finish it · Enter change every listed pane · Esc cancel";
  if (m.k === "pane" && m.snip) hint = snippetHint; // the picker answers its own keys, whatever else the pane has open
  if (m.k === "pane" && m.snipNew) hint = snipNewHint; // while one is typed, the prompt answers Enter and Esc
  if (m.k === "pane") hint = afterSendHint(hint, app.afterSend);
  const toast = m.k === "list" && (app.renaming || app.bulkModel || app.filtering) ? null : app.toast;
  const scope = m.k === "list" && app.tab === "panes" ? [projectNote(app.chips(), app.project), app.narrowNote()].filter(Boolean).join(" · ") : "";
  const foot = m.k === "list" && app.renaming
    ? paintRow(`${t.cyan("Name:")} ${t.fg(app.renaming.text)}${t.cyan("▌")}`, w, PALETTE.darkTitanium)
    : m.k === "list" && app.bulkModel
    ? paintRow(`${t.cyan(bulkPrompt(app.bulkModel))}${t.cyan("▌")}`, w, PALETTE.darkTitanium)
    : m.k === "list" && app.filtering
    ? paintRow(`${t.cyan("/")}${t.fg(activeFilter)}${t.cyan("▌")}`, w, PALETTE.darkTitanium)
    : activeFilter || scope
      ? paintRow(t.muted(m.k === "list" && app.tab === "panes" ? ` ${[activeFilter && `Filter: ${activeFilter}`, scope].filter(Boolean).join(" · ")} (Esc clears)` : ` Filter: ${activeFilter} (Esc clears · o next routine)`), w)
      : m.k === "list" && app.tab === "sessions" && routineNames(app.sessions).length > 0
        ? paintRow(t.muted(" o: one routine's sessions"), w)
        : paintRow("", w);
  const bulkPicks = m.k === "list" && app.bulkModel?.options?.length ? [paintRow(t.muted(modelOptionsRow(app.bulkModel.options)), w, PALETTE.darkTitanium)] : [];
  const feet = toast ? toastRows(toast, w) : [...bulkPicks, foot]; // a notice may take rows from the body, never from the hints
  const keys = hintRows(hint, w).map((r) => paintRow(` ${formatHints(r)}`, w, PALETTE.darkTitanium));
  // The windows above were cut to one hint row; a longer hint redraws them shorter, so the newest line is not what is lost.
  if (keys.length - 1 > spare) {
    if (scroll) Object.assign(m, scroll); // the first draw turned "scrolled to row 27" into "at the bottom" for a window one row longer
    return renderApp(app, keys.length - 1);
  }
  const out = [...headerLines(app.tab, badges, app.quota, ap, w), ...lines.slice(0, body - (feet.length - 1))];
  while (out.length < h - keys.length - feet.length) out.push("");
  // Nothing may be longer than the terminal is wide, or it wraps and pushes the header off the top.
  return [...out, ...feet, ...keys].map((l) => clip(l, w));
}
