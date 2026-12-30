// HTTP routes added for the remote control plane (contracts EPI-RCP-CT-001 and EPI-STR-CT-001).

import { decodePaneId, MAX_LINE_CHARS, PANE_ID_RE } from "./agents.ts";
import { isAuthed, isDirect, requireWrite } from "./auth.ts";
import type { FinishEvent, Notifier } from "./notify.ts";
import { readBattery, readCpu, readDisk, readMemory } from "./system.ts";
import { tmuxStatus } from "./tmux-check.ts";
import { backend } from "./panes.ts";
import { freshQuota } from "./quota-refresh.ts";
import { quotaPace } from "./quota-pace.ts";
import { isRange } from "./stats.ts";
import { buildAlibaba, buildSummary, isSource, reportFor } from "./stats-summary.ts";
import { isSubscription, sendToAll, type Sender, type SubscriptionStore, type Vapid } from "./push.ts";
import { getScreen, sendNamedKey, sendText } from "./screen.ts";
import { liveCollect } from "./router-collect.ts";
import { clearScreen } from "./clear.ts";
import { viewJump, viewScroll } from "./viewscroll.ts";
import { MAX_FILE_BYTES, MAX_IMAGE_BYTES, attachFile, attachImage } from "./uploads.ts";
import { closeAgent, removeAnyPane, restartAgent } from "./lifecycle.ts";
import { isLaunchAgent, openAgent } from "./launch.ts";
import { handleAgyMedia } from "./agy-media.ts";
import { handleRoutes } from "./route-chain.ts";
import { handleBlob } from "./blobs.ts";
import { handleUpload } from "./upload-view.ts";
import type { Digest } from "./digest-service.ts";
import { handleClaudeImage } from "./claude-images.ts";

export interface ApiContext {
  token: string | null;
  store: SubscriptionStore;
  vapid: Vapid;
  send: Sender;
  notifier: Notifier;
  digest: Digest;
}

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");

function result({ status, ...body }: { ok: boolean; status?: number } & Record<string, unknown>): Response {
  return Response.json(body, { status: body.ok ? 200 : (status ?? 500) });
}

/** Returns null when the path is not one of these routes. */
export async function handleApi(req: Request, url: URL, ctx: ApiContext): Promise<Response | null> {
  const path = url.pathname;
  const post = req.method === "POST";

  const blob = (await handleBlob(req, url, ctx.token)) ?? (await handleClaudeImage(req, url, ctx.token)) ?? (await handleAgyMedia(req, url, ctx.token)) ?? (await handleUpload(req, url, ctx.token));
  if (blob) return blob;
  const routed = await handleRoutes(req, url, ctx.token, ctx.store, ctx.digest);
  if (routed) return routed;

  const pane = path.match(/^\/api\/panes\/([^/]+)\/(screen|send|key|open|close|restart|new|resume|image|file|bottom|top|scroll|clear|remove)$/);
  if (pane) {
    const [, rawId, action] = pane;
    const paneId = decodePaneId(rawId!);
    if (!paneId) return fail(400, "Bad pane id.");
    if (action === "screen" && req.method === "GET") {
      if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
      return result(await getScreen(paneId, Number(url.searchParams.get("lines") ?? 60), url.searchParams.get("color") === "1"));
    }
    if (post && (action === "close" || action === "remove" || action === "restart" || action === "new" || action === "resume")) {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      if (action === "remove") return result(await removeAnyPane(paneId));
      return result(await (action === "close" ? closeAgent(paneId) : restartAgent(paneId, action)));
    }
    if (action === "scroll" && req.method === "GET") {
      if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
      const state = await viewScroll(paneId);
      return state === null ? fail(404, "Pane no longer exists.") : Response.json({ ok: true, ...state });
    }
    if (post && action === "clear") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      return result(await clearScreen(paneId));
    }
    if (post && action === "bottom") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      return (await viewJump(paneId, "bottom")) ? Response.json({ ok: true }) : fail(404, "Pane no longer exists.");
    }
    if (post && action === "top") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      return (await viewJump(paneId, "top")) ? Response.json({ ok: true }) : fail(404, "Pane no longer exists.");
    }
    if (post && action === "image") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      if (Number(req.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return fail(413, "Image is too large.");
      // Pasting reads the pane's tty and types into it; a pane that lives inside this process has no tty to address.
      if (backend() !== "tmux") return fail(503, "Pasting an image into a pane needs tmux.");
      return result(await attachImage(paneId, new Uint8Array(await req.arrayBuffer())));
    }
    if (post && action === "file") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) return fail(413, "File is too large.");
      // A document only has to land on disk for the agent to open it, so this works on any backend, not just tmux.
      return result(await attachFile(paneId, url.searchParams.get("name") ?? "file", new Uint8Array(await req.arrayBuffer())));
    }
    if (post && action === "open") {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      const body = await readJson(req);
      const agent = body.agent;
      if (!isLaunchAgent(agent)) return fail(400, "agent must be omp, agy or claude.");
      const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : null;
      return result(await openAgent(paneId, agent, model));
    }
    if (post && (action === "send" || action === "key")) {
      const denied = requireWrite(req, ctx.token);
      if (denied) return denied;
      const body = await readJson(req);
      if (action === "key") return result(await sendNamedKey(paneId, str(body.key, 16)));
      const text = str(body.text, MAX_LINE_CHARS + 1);
      if (!text || text.length > MAX_LINE_CHARS) return fail(400, `Text must be 1-${MAX_LINE_CHARS} characters.`);
      // A manual send is the answer to a still-open routing proposal, if one carried this message.
      liveCollect().noticeSend(paneId, text);
      return result(await sendText(paneId, text));
    }
    return null;
  }

  if (path === "/api/quota" && req.method === "GET") {
    if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, ...quotaPace().attach(await freshQuota()) });
  }

  if ((path === "/api/stats" || path === "/api/stats/summary") && req.method === "GET") {
    if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
    const range = url.searchParams.get("range") ?? "7d";
    if (!isRange(range)) return fail(400, "range must be today, 7d, 30d or all");
    if (path === "/api/stats/summary") return Response.json({ ok: true, range, agents: await buildSummary(range), alibaba: await buildAlibaba(range) });
    const source = url.searchParams.get("source") ?? "omp";
    if (!isSource(source)) return fail(400, "source must be omp, agy, claude or alibaba");
    try {
      const report = await reportFor(source, range);
      return report ? Response.json({ ok: true, ...report }) : fail(404, "No omp stats database yet: run `omp stats` once.");
    } catch (err) {
      return fail(500, (err as Error).message);
    }
  }

  if (path === "/api/system" && req.method === "GET") {
    if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, battery: readBattery(), cpu: await readCpu(), memory: readMemory(), disk: readDisk(), tmux: tmuxStatus(), panes: { backend: backend() } });
  }

  if (path === "/api/push/key" && req.method === "GET") {
    if (!isAuthed(req, ctx.token)) return fail(401, "unauthorized");
    return Response.json({ publicKey: ctx.vapid.publicKey });
  }

  if (post && path.startsWith("/api/push/")) {
    const denied = requireWrite(req, ctx.token);
    if (denied) return denied;
    const body = await readJson(req);
    if (path === "/api/push/subscribe") {
      if (!isSubscription(body)) return fail(400, "Not a push subscription.");
      ctx.store.add(body);
      return Response.json({ ok: true });
    }
    if (path === "/api/push/unsubscribe") {
      ctx.store.remove(str(body.endpoint, 2048));
      return Response.json({ ok: true });
    }
    if (path === "/api/push/test") {
      const sent = await sendToAll(ctx.store, ctx.send, { title: "em-pi", body: "Test notification", paneId: null, tag: "test" });
      return Response.json({ ok: true, ...sent });
    }
    return null;
  }

  if (post && path === "/api/notify") {
    const denied = requireWrite(req, ctx.token);
    if (denied) return denied;
    if (!isDirect(req)) return fail(403, "Finish events must come from this machine, not through a proxy.");
    const body = await readJson(req);
    const paneId = str(body.paneId, 16);
    const ev: FinishEvent = {
      paneId: PANE_ID_RE.test(paneId) ? paneId : null,
      agent: str(body.agent, 32) || "agent",
      project: str(body.project, 80) || "unknown",
      summary: str(body.summary, 300),
      source: "hook",
    };
    return Response.json({ ok: true, ...(await ctx.notifier.finish(ev)) });
  }

  return null;
}
