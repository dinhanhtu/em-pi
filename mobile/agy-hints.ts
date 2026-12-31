// Transcript-based ghost text (suggested next reply) and session recap for idle agy panes.
// agy does not draw dim ghost text or recaps natively, so this reads a bounded tail of the
// pane's transcript JSONL and calls local Ollama (/api/generate) in the background, caching
// results per (sessionId, size, mtimeMs) with failure backoff and stale-result discard.

import { openSync, readSync, closeSync, statSync } from "node:fs";
import { agyDir, agySessForCwd, listAgySessions, transcriptPath } from "./agy-sessions.ts";
import { renderAgyEntry } from "./agy-transcript.ts";

const TAIL_BYTES = 32_768;
const MAX_TURNS = 12;
const MAX_TURN_CHARS = 800;
const MAX_RECAP_CHARS = 240;
const MAX_GHOST_CHARS = 280;

export interface LocalHintConfig {
  enabled: boolean;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  backoffMs: number;
}

export interface AgyHintResult {
  ghost: string | null;
  recap: string | null;
}

interface CacheEntry {
  key: string;
  result: AgyHintResult;
  createdAt: number;
  failedUntil?: number;
}

export interface TranscriptRef {
  sessionId: string;
  file: string;
  size: number;
  mtimeMs: number;
  key: string;
}

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface AgyHintsDeps {
  fetchFn?: FetchLike;
  now?: () => number;
  config?: () => LocalHintConfig;
  resolveTranscript?: (cwd: string) => TranscriptRef | null;
  isBusy?: (paneId: string) => boolean;
}

function defaultLlmUrl(env: Record<string, string | undefined>): string {
  const raw = env.EM_PI_AGY_LLM_URL ?? env.OLLAMA_HOST;
  if (!raw) return "http://127.0.0.1:11434";
  const withScheme = /^https?:\/\//.test(raw) ? raw : `http://${raw}`;
  return withScheme.replace(/\/$/, "");
}

export function loadAgyHintConfig(env: Record<string, string | undefined> = process.env): LocalHintConfig {
  const rawTimeout = Number(env.EM_PI_AGY_LLM_TIMEOUT_MS);
  const rawBackoff = Number(env.EM_PI_AGY_LLM_BACKOFF_MS);
  return {
    enabled: env.EM_PI_AGY_GHOST !== "0",
    baseUrl: defaultLlmUrl(env),
    model: env.EM_PI_AGY_LLM_MODEL ?? "qwen2.5-coder:3b",
    timeoutMs: Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : 30_000,
    backoffMs: Number.isFinite(rawBackoff) && rawBackoff >= 0 ? rawBackoff : 60_000,
  };
}

export function transcriptRefForFile(sessionId: string, file: string): TranscriptRef | null {
  const st = statSync(file, { throwIfNoEntry: false });
  if (!st) return null;
  const mtimeMs = Math.floor(st.mtimeMs);
  return { sessionId, file, size: st.size, mtimeMs, key: `${sessionId}:${st.size}:${mtimeMs}` };
}

export function resolveAgyTranscriptForCwd(cwd: string, root = agyDir()): TranscriptRef | null {
  if (!cwd) return null;
  const s = agySessForCwd(listAgySessions(200, root), cwd);
  if (!s) return null;
  return transcriptRefForFile(s.id, transcriptPath(root, s.id));
}

/** Reads only the last TAIL_BYTES of a JSONL file and formats recent user/assistant turns. */
export function readAgyTailContext(file: string, sessionId = "", maxBytes = TAIL_BYTES): string {
  const st = statSync(file, { throwIfNoEntry: false });
  if (!st || st.size === 0) return "";
  const start = Math.max(0, st.size - maxBytes);
  const len = st.size - start;
  const buf = Buffer.allocUnsafe(len);
  const fd = openSync(file, "r");
  let read = 0;
  try {
    read = readSync(fd, buf, 0, len, start);
  } finally {
    closeSync(fd);
  }
  const chunk = buf.subarray(0, read).toString("utf8");
  const lines = chunk.split("\n");
  if (start > 0) lines.shift(); // drop partial first JSONL line

  const turns: string[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    for (const entry of renderAgyEntry(obj, sessionId)) {
      if (entry.kind !== "user" && entry.kind !== "assistant") continue;
      const text = entry.text.trim().slice(0, MAX_TURN_CHARS);
      if (!text) continue;
      turns.push(`${entry.kind === "user" ? "User" : "Assistant"}: ${text}`);
    }
  }
  return turns.slice(-MAX_TURNS).join("\n\n");
}

function normalizeLine(v: unknown, maxLen: number): string | null {
  if (typeof v !== "string") return null;
  const cleaned = v.replace(/[`*_#>]+/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trimEnd()}…` : cleaned;
}

export function parseHintJson(raw: string): AgyHintResult {
  try {
    const obj = JSON.parse(raw) as { recap?: unknown; ghost?: unknown };
    return {
      recap: normalizeLine(obj.recap, MAX_RECAP_CHARS),
      ghost: normalizeLine(obj.ghost, MAX_GHOST_CHARS),
    };
  } catch {
    return { recap: null, ghost: null };
  }
}

function buildPrompt(context: string): string {
  return [
    "You summarize an AI coding session that just became idle.",
    'Return ONLY valid JSON: {"recap":"...","ghost":"..."}',
    "- recap: 1-2 short plain sentences summarizing what the assistant just finished and current state (max 220 chars).",
    "- ghost: ONE likely short follow-up message the user would send next (imperative, concrete, max 120 chars), or empty string if none.",
    "- Do NOT invent destructive commands (rm -rf, git reset --hard, force push).",
    "",
    "Recent transcript:",
    context,
  ].join("\n");
}

const EMPTY: AgyHintResult = { ghost: null, recap: null };

export class AgyHintsCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly inFlight = new Set<string>();
  private readonly liveBusy = new Map<string, boolean>();
  private readonly fetchFn: FetchLike;
  private readonly now: () => number;
  private readonly config: () => LocalHintConfig;
  private readonly resolveTranscript: (cwd: string) => TranscriptRef | null;
  private readonly externalBusy?: (paneId: string) => boolean;

  constructor(deps: AgyHintsDeps = {}) {
    this.fetchFn = deps.fetchFn ?? fetch;
    this.now = deps.now ?? Date.now;
    this.config = deps.config ?? loadAgyHintConfig;
    this.resolveTranscript = deps.resolveTranscript ?? resolveAgyTranscriptForCwd;
    this.externalBusy = deps.isBusy;
  }

  /**
   * Returns the cached hint immediately (never blocks on the LLM). When idle, enabled, uncached,
   * and not in flight or backoff, kicks off a background Ollama request for this pane.
   */
  getOrQueue(paneId: string, cwd: string, busy: boolean, refOverride?: TranscriptRef | null): AgyHintResult {
    this.liveBusy.set(paneId, busy);
    if (busy) return EMPTY;
    const cfg = this.config();
    if (!cfg.enabled) return EMPTY;
    const ref = refOverride !== undefined ? refOverride : this.resolveTranscript(cwd);
    if (!ref) return EMPTY;

    const hit = this.entries.get(paneId);
    const ts = this.now();
    if (hit?.key === ref.key) {
      if (hit.failedUntil && ts < hit.failedUntil) return EMPTY;
      if (!hit.failedUntil) return hit.result;
    }
    if (!this.inFlight.has(paneId)) {
      this.inFlight.add(paneId);
      void this.generate(paneId, ref, cfg).finally(() => {
        this.inFlight.delete(paneId);
      });
    }
    return EMPTY;
  }

  /** Wait for an in-flight refresh (used by deterministic unit tests). */
  async flush(): Promise<void> {
    while (this.inFlight.size > 0) {
      await new Promise((r) => setTimeout(r, 5));
    }
  }

  prune(activePaneIds: Set<string>): void {
    for (const id of this.entries.keys()) if (!activePaneIds.has(id)) this.entries.delete(id);
    for (const id of this.liveBusy.keys()) if (!activePaneIds.has(id)) this.liveBusy.delete(id);
  }

  private async generate(paneId: string, ref: TranscriptRef, cfg: LocalHintConfig): Promise<void> {
    const context = readAgyTailContext(ref.file, ref.sessionId);
    if (!context) {
      this.entries.set(paneId, { key: ref.key, result: EMPTY, createdAt: this.now() });
      return;
    }
    try {
      const res = await this.fetchFn(`${cfg.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: cfg.model,
          prompt: buildPrompt(context),
          format: "json",
          stream: false,
          options: { temperature: 0.2, num_predict: 160 },
        }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { response?: unknown };
      if (typeof data.response !== "string") throw new Error("missing response");
      const parsed = parseHintJson(data.response);
      // Discard stale results if the pane became busy or the transcript changed while waiting.
      const busyNow = this.externalBusy ? this.externalBusy(paneId) : (this.liveBusy.get(paneId) ?? false);
      const refNow = transcriptRefForFile(ref.sessionId, ref.file);
      if (busyNow || !refNow || refNow.key !== ref.key) return;
      if (!parsed.ghost && !parsed.recap) {
        this.entries.set(paneId, { key: ref.key, result: EMPTY, createdAt: this.now(), failedUntil: this.now() + cfg.backoffMs });
        return;
      }
      this.entries.set(paneId, { key: ref.key, result: parsed, createdAt: this.now() });
    } catch {
      const ts = this.now();
      this.entries.set(paneId, { key: ref.key, result: EMPTY, createdAt: ts, failedUntil: ts + cfg.backoffMs });
    }
  }
}

export const agyHints = new AgyHintsCache();
