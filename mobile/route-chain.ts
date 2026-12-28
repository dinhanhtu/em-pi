// The route families that each own a file, tried in order; the first that recognises the path answers.

import type { SubscriptionStore } from "./push.ts";
import type { Digest } from "./digest-service.ts";
import { handleDigest } from "./digest-routes.ts";
import { handleAccount } from "./account-routes.ts";
import { handleCompact } from "./compact.ts";
import { handleCompactions } from "./compaction-routes.ts";
import { handlePaneModel, handlePanesModel } from "./pane-model.ts";
import { handlePaneAccountPin } from "./pane-pin.ts";
import { handleAlerts } from "./alert-routes.ts";
import { handleGeminiNotes } from "./gemini-routes.ts";
import { handleOsNotices } from "./os-notice-routes.ts";
import { handleGates } from "./gate-routes.ts";
import { handleRoutines } from "./routine-routes.ts";
import { handleAnswer } from "./answer-routes.ts";
import { handleApproval } from "./approval-routes.ts";
import { handleAsk } from "./ask-routes.ts";
import { handleGhost } from "./ghost-routes.ts";
import { handleUpload } from "./upload-routes.ts";
import { handleMonitor } from "./monitor-routes.ts";
import { handleSteward } from "./steward-routes.ts";
import { handleRouter } from "./router-routes.ts";
import { handleTranslate } from "./translate-routes.ts";
import { handleWording } from "./wording-routes.ts";
import { handleConsole } from "./console-routes.ts";
import { handleConsoleHistory } from "./console-history-routes.ts";
import { handleExplorer } from "./explorer-routes.ts";
import { handleGit } from "./git-routes.ts";
import { handleGitSubjects } from "./git-subjects-routes.ts";
import { handleOpen } from "./open-routes.ts";
import { handlePcnode } from "./pcnode-routes.ts";
import { handleSonus } from "./sonus-routes.ts";
import { handlePins } from "./pin-routes.ts";
import { handlePaneMute } from "./pane-mute-routes.ts";
import { handlePaneName } from "./pane-name-routes.ts";
import { handlePanePin } from "./pane-pin-routes.ts";
import { handlePaneWatch } from "./pane-watch-routes.ts";
import { handleProjects } from "./project-routes.ts";
import { handlePrefs } from "./push-routes.ts";
import { handleQueued } from "./queued-routes.ts";
import { handleSnooze } from "./snooze-routes.ts";
import { handleQuotaLevel } from "./quota-level-routes.ts";
import { handleReply } from "./reply-routes.ts";
import { handleResume } from "./resume-routes.ts";
import { handleSearch } from "./search-routes.ts";
import { handleSessions } from "./session-routes.ts";
import { handleSnippets } from "./snippet-routes.ts";
import { handleTasks } from "./task-routes.ts";
import { handleTime } from "./time-routes.ts";
import { handleUsage } from "./usage-routes.ts";
import { handleRoutineSpend } from "./routine-spend.ts";
import { handleHandover } from "./handover-routes.ts";
import { handleAutopilot } from "./autopilot-routes.ts";
import { handleWebhook } from "./webhook-routes.ts";
import { handleDiagram } from "./diagram-routes.ts";
import { handleTts } from "./tts-routes.ts";
import { handleStt } from "./stt-routes.ts";
import { handleTell } from "./tell-routes.ts";

export async function handleRoutes(req: Request, url: URL, token: string | null, store: SubscriptionStore, digest: Digest): Promise<Response | null> {
  return (
    (await handleWebhook(req, url)) ??
    (await handleDiagram(req, url, token)) ??
    (await handleTts(req, url, token)) ??
    (await handleStt(req, url, token)) ??
    (await handleTell(req, url, token)) ??
    (await handleTime(req, url, token)) ??
    (await handleUsage(req, url, token)) ??
    (await handleRoutineSpend(req, url, token)) ??
    (await handleAutopilot(req, url, token)) ??
    (await handleSearch(req, url, token)) ??
    (await handleAccount(req, url, token)) ??
    (await handleCompact(req, url, token)) ??
    (await handleCompactions(req, url, token)) ??
    (await handlePanesModel(req, url, token)) ??
    (await handlePaneModel(req, url, token)) ??
    (await handlePaneAccountPin(req, url, token)) ??
    (await handleResume(req, url, token)) ??
    (await handleHandover(req, url, token)) ??
    (await handleQuotaLevel(req, url, token)) ??
    (await handleOpen(req, url, token)) ??
    (await handleSessions(req, url, token)) ??
    (await handleProjects(req, url, token)) ??
    (await handleTasks(req, url, token)) ??
    (await handleQueued(req, url, token)) ??
    (await handleSnooze(req, url, token)) ??
    (await handleAlerts(req, url, token)) ??
    (await handleGeminiNotes(req, url, token)) ??
    (await handleOsNotices(req, url, token)) ??
    (await handleGates(req, url, token)) ??
    (await handleRoutines(req, url, token)) ??
    (await handlePaneMute(req, url, token)) ??
    (await handlePaneWatch(req, url, token)) ??
    (await handlePanePin(req, url, token)) ??
    (await handlePaneName(req, url, token)) ??
    (await handleGhost(req, url, token)) ??
    (await handleUpload(req, url, token)) ??
    (await handleSteward(req, url, token)) ??
    (await handleRouter(req, url, token)) ??
    (await handleTranslate(req, url, token)) ??
    (await handleWording(req, url, token)) ??
    (await handleMonitor(req, url, token)) ??
    (await handlePins(req, url, token)) ??
    (await handleSnippets(req, url, token)) ??
    (await handleAnswer(req, url, token)) ??
    (await handleAsk(req, url, token)) ??
    (await handleApproval(req, url, token)) ??
    (await handleReply(req, url, token)) ??
    (await handlePcnode(req, url, token)) ??
    (await handleSonus(req, url, token)) ??
    (await handleConsoleHistory(req, url, token)) ??
    (await handleConsole(req, url, token)) ??
    (await handleExplorer(req, url, token)) ??
    (await handleGitSubjects(req, url, token)) ??
    (await handleGit(req, url, token)) ??
    (await handleDigest(req, url, token, digest)) ??
    (await handlePrefs(req, url, token, store))
  );
}
