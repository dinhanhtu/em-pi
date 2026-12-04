// The route families that each own a file, tried in order; the first that recognises the path answers.

import type { SubscriptionStore } from "./push.ts";
import { handleAnswer } from "./answer-routes.ts";
import { handleApproval } from "./approval-routes.ts";
import { handleAsk } from "./ask-routes.ts";
import { handleGit } from "./git-routes.ts";
import { handlePins } from "./pin-routes.ts";
import { handlePanePin } from "./pane-pin-routes.ts";
import { handleProjects } from "./project-routes.ts";
import { handlePrefs } from "./push-routes.ts";
import { handleReply } from "./reply-routes.ts";
import { handleSessions } from "./session-routes.ts";
import { handleSnippets } from "./snippet-routes.ts";
import { handleTranscribe } from "./transcribe-routes.ts";

export async function handleRoutes(req: Request, url: URL, token: string | null, store: SubscriptionStore): Promise<Response | null> {
  return (
    (await handleSessions(req, url, token)) ??
    (await handleProjects(req, url, token)) ??
    (await handlePanePin(req, url, token)) ??
    (await handlePins(req, url, token)) ??
    (await handleSnippets(req, url, token)) ??
    (await handleAnswer(req, url, token)) ??
    (await handleAsk(req, url, token)) ??
    (await handleApproval(req, url, token)) ??
    (await handleReply(req, url, token)) ??
    (await handleTranscribe(req, url, token)) ??
    (await handleGit(req, url, token)) ??
    (await handlePrefs(req, url, token, store))
  );
}
