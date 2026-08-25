/**
 * em-agent-comms — agent-comms Pi extension bridge for earendil Pi.
 *
 * Wraps the agent-comms bridge using @earendil-works/pi-ai types so the
 * extension loads cleanly without the @mariozechner/pi-ai peer dependency
 * that agent-comms bundles. All core logic delegates to agent-comms modules
 * loaded at runtime via Pi's global npm store.
 *
 * Requires: pi install npm:agent-comms -g
 */
import type { ExtensionAPI, ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { fileURLToPath } from "node:url";
import * as fs from "node:fs";
import * as path from "node:path";
import { Type } from "typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import { homedir } from "node:os";

// ---------------------------------------------------------------------------
// Inbox persistence types
// ---------------------------------------------------------------------------

interface InboxMessage {
  id: string;
  ts: string;
  from: string;
  room: string | undefined;
  content: string;
  acked: boolean;
  raw: DeliveryEvent;
}

// ---------------------------------------------------------------------------
// Runtime module loader
// ---------------------------------------------------------------------------

/**
 * Candidate store bases, checked in order:
 * 1. em-pi/node_modules/ — populated by `pi install .` in the em-pi directory
 *    (agent-comms is in optionalDependencies, so it lands here automatically)
 * 2. ~/.omp/agent/npm/node_modules/ — omp global store
 * 3. ~/.pi/agent/npm/node_modules/ — legacy pi global store
 */
const LOCAL_NODE_MODULES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../node_modules"
);
const PI_STORE_BASES = [
  LOCAL_NODE_MODULES,
  path.join(homedir(), ".omp", "agent", "npm", "node_modules"),
  path.join(homedir(), ".pi", "agent", "npm", "node_modules"),
];

/**
 * Resolve a module from any store via file-URL import().
 * Works for both package roots (ESM-only exports) and direct sub-paths.
 * Probes stores in order: local node_modules → omp → pi.
 */
async function piImport(specifier: string): Promise<unknown> {
  for (const base of PI_STORE_BASES) {
    // Direct file path (sub-path specifier like pkg/dist/foo.js)
    const directPath = path.join(base, specifier);
    if (fs.existsSync(directPath)) {
      try { return await import("file://" + directPath); } catch { /* try next */ }
    }
    // Package root — resolve via exports map
    const pkgPath = path.join(base, specifier, "package.json");
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as Record<string, unknown>;
      const exp = (pkg["exports"] as Record<string, unknown> | undefined)?.["."];
      let entry: string | undefined;
      if (typeof exp === "object" && exp !== null) {
        const imp = (exp as Record<string, unknown>)["import"] ?? (exp as Record<string, unknown>)["default"];
        if (typeof imp === "string") entry = path.join(base, specifier, imp);
      } else if (typeof exp === "string") {
        entry = path.join(base, specifier, exp);
      }
      if (!entry && typeof pkg["main"] === "string") entry = path.join(base, specifier, pkg["main"]);
      if (!entry) continue;
      return await import("file://" + entry);
    } catch { /* try next store */ }
  }
  throw new Error(`piImport: '${specifier}' not found in any store`);
}
/** Extract TCP port from a net.AddressInfo-shaped address, or undefined for pipe/null. */
function serverPort(addr: unknown): number | undefined {
  if (addr === null || typeof addr !== "object" || !("port" in addr)) return undefined;
  const record = addr as Record<string, unknown>;
  return typeof record["port"] === "number" ? record["port"] : undefined;
}

// ---------------------------------------------------------------------------
// Types for the agent-comms modules we load at runtime
// ---------------------------------------------------------------------------

interface DeliveryEvent {
  type: string;
  [key: string]: unknown;
}

interface MeshStoreInstance {
  peerId: string;
  connected: boolean;
  onDelivery: ((targetId: string, event: DeliveryEvent) => void) | undefined;
  events: unknown;
  discovery: unknown;
  setTransport(t: unknown): void;
  init(): Promise<void>;
  setAgentOffline(agentId: string): Promise<void>;
  shutdown(): Promise<void>;
}

interface CommsToolInstance {
  handle(ctx: unknown, action: unknown): Promise<{ content: string; isError: boolean }>;
}

interface WebHandle {
  server: { address(): unknown; close(): void };
  wss: { close(): void };
}

interface CommsModules {
  MeshStore: new () => MeshStoreInstance;
  CommsTool: new (store: MeshStoreInstance, discovery: unknown) => CommsToolInstance;
  buildAction(params: Record<string, unknown>): unknown;
  ensureProjectRoom(store: MeshStoreInstance, agentId: string, cwd: string): Promise<void>;
  ensureRegistered(opts: {
    store: MeshStoreInstance;
    cwd: string;
    harness: string;
    defaultName: string;
  }): Promise<{ agentId: string }>;
  extractStreamingBehavior(event: DeliveryEvent): string | undefined;
  formatDeliveryEvent(event: DeliveryEvent): string;
  isActionableEvent(event: DeliveryEvent): boolean;
}

interface TlsTransportCtor {
  new (events: unknown, identity: unknown): unknown;
}

interface IdentityModule {
  generateIdentity(): { fingerprint: string };
}

interface NanoidModule {
  nanoid(size?: number): string;
}

interface WebServerModule {
  tryStartWebServer(ctrl: unknown): Promise<WebHandle>;
}

interface ChatControllerModule {
  ChatController: {
    fromExisting(
      store: MeshStoreInstance,
      ctx: { agentId: string; harness: string; cwd: string; pid: number }
    ): unknown;
  };
}

// ---------------------------------------------------------------------------
// Module loading helpers
// ---------------------------------------------------------------------------

async function loadAgentComms(): Promise<{
  core: CommsModules;
  tls: TlsTransportCtor;
  identity: IdentityModule;
  nanoid: NanoidModule;
  webServer: WebServerModule | null;
  chatController: ChatControllerModule | null;
} | null> {
  let core: CommsModules;
  let tls: TlsTransportCtor;
  let identity: IdentityModule;
  let nanoid: NanoidModule;
  try {
    core = (await piImport("agent-comms")) as CommsModules;
    const tlsMod = (await piImport("agent-comms/dist/core/tls-transport.js")) as { TlsTransport: TlsTransportCtor };
    tls = tlsMod.TlsTransport;
    identity = (await piImport("agent-comms/dist/core/identity.js")) as IdentityModule;
    nanoid = (await piImport("agent-comms/dist/core/nanoid.js")) as NanoidModule;
  } catch {
    return null;
  }
  // Web UI server and chat controller are optional — their frontend build may be missing.
  let webServer: WebServerModule | null = null;
  let chatController: ChatControllerModule | null = null;
  try {
    webServer = (await piImport("agent-comms/dist/bridges/user/web/server.js")) as WebServerModule;
    chatController = (await piImport("agent-comms/dist/bridges/user/controller.js")) as ChatControllerModule;
  } catch {
    // Web UI unavailable (frontend not built in this agent-comms install) — mesh still works.
  }
  return { core, tls, identity, nanoid, webServer, chatController };
}

// ---------------------------------------------------------------------------
// Inbox helpers
// ---------------------------------------------------------------------------

/** Returns the JSONL path for an agent's persistent inbox. */
function inboxPath(agentId: string): string {
  return path.join(homedir(), ".em", "agent-inbox", `${agentId}.jsonl`);
}

/** Ensure the inbox directory exists (sync, called once). */
function ensureInboxDir(agentId: string): void {
  fs.mkdirSync(path.dirname(inboxPath(agentId)), { recursive: true });
}

/** Read all inbox messages for an agent. Returns [] if the file doesn't exist. */
function readInbox(agentId: string): InboxMessage[] {
  const p = inboxPath(agentId);
  if (!fs.existsSync(p)) return [];
  return fs
    .readFileSync(p, "utf8")
    .split("\n")
    .filter((l) => l.trim().length > 0)
    .map((l) => JSON.parse(l) as InboxMessage);
}

/** Append a single message to the inbox JSONL (atomic line append). */
function appendInbox(agentId: string, msg: InboxMessage): void {
  ensureInboxDir(agentId);
  fs.appendFileSync(inboxPath(agentId), JSON.stringify(msg) + "\n");
}

/**
 * Mark messages as acked and rewrite the inbox file.
 * Pass ids=[] to ack ALL unacked messages.
 */
function ackInbox(agentId: string, ids: string[]): { ackedCount: number } {
  const msgs = readInbox(agentId);
  const ackAll = ids.length === 0;
  let ackedCount = 0;
  const updated = msgs.map((m) => {
    if (!m.acked && (ackAll || ids.includes(m.id))) {
      ackedCount++;
      return { ...m, acked: true };
    }
    return m;
  });
  fs.writeFileSync(inboxPath(agentId), updated.map((m) => JSON.stringify(m)).join("\n") + "\n");
  return { ackedCount };
}

/**
 * Remove acked messages from the inbox file (compaction).
 * Returns number of messages removed.
 */
function clearInbox(agentId: string): { removedCount: number } {
  const msgs = readInbox(agentId);
  const kept = msgs.filter((m) => !m.acked);
  fs.writeFileSync(inboxPath(agentId), kept.map((m) => JSON.stringify(m)).join("\n") + (kept.length > 0 ? "\n" : ""));
  return { removedCount: msgs.length - kept.length };
}

// ---------------------------------------------------------------------------
// Extension factory
// ---------------------------------------------------------------------------

export default async function (pi: ExtensionAPI) {
  const mods = await loadAgentComms();

  if (!mods) {
    // agent-comms not installed — register a stub tool that explains how to install
    pi.on("session_start", (_event, ctx) => {
      ctx.ui.notify(
        "em-agent-comms: agent-comms not installed. Run: pi install npm:agent-comms -g",
        "warning"
      );
    });

    pi.registerTool({
      name: "agent_comms",
      label: "Agent Comms (unavailable)",
      description:
        "Cross-harness agent communication mesh — NOT AVAILABLE. Install with: pi install npm:agent-comms -g",
      parameters: Type.Object({
        action: Type.String({ description: "Action (unavailable — install agent-comms)" }),
      }),
      async execute(_id, _params, _signal, _onUpdate, _ctx) {
        return {
          content: [
            {
              type: "text" as const,
              text: "agent-comms is not installed. Run: pi install npm:agent-comms -g",
            },
          ],
          details: {},
          isError: true,
        };
      },
    });
    return;
  }

  const { core, tls: TlsTransport, identity: identityMod, nanoid: nanoidMod, webServer, chatController } = mods;

  // Build store with TLS mesh transport
  const identity = identityMod.generateIdentity();
  const store = new core.MeshStore();
  store.peerId = identity.fingerprint;
  store.setTransport(new TlsTransport(store.events, identity));
  const tool = new core.CommsTool(store, store.discovery);

  let agentId: string | undefined;
  let webHandle: WebHandle | undefined;
  let uiCtx: ExtensionUIContext | undefined;
  let projectRoom: string | undefined;
  const informationalBuffer: string[] = [];

  // LRU dedup for delivery events
  const recentDeliveries = new Set<string>();
  const MAX_DEDUP_ENTRIES = 100;

  function refreshStatus() {
    if (!uiCtx) return;
    const parts: string[] = [];
    if (projectRoom) parts.push(`💬 ${projectRoom}`);
    if (webHandle) {
      const port = serverPort(webHandle.server.address());
      if (port) parts.push(`http://127.0.0.1:${String(port)}`);
    }
    if (informationalBuffer.length > 0) parts.push(`📬 ${String(informationalBuffer.length)}`);
    uiCtx.setStatus("comms", parts.length > 0 ? parts.join("  ") : undefined);
  }

  store.onDelivery = (_targetId: string, event: DeliveryEvent) => {
    const key = `${event.type}:${core.formatDeliveryEvent(event)}`;
    if (recentDeliveries.has(key)) return;
    recentDeliveries.add(key);
    if (recentDeliveries.size > MAX_DEDUP_ENTRIES) {
      const entries = Array.from(recentDeliveries);
      const half = Math.floor(entries.length / 2);
      for (let i = 0; i < half; i++) {
        const entry = entries[i];
        if (entry !== undefined) recentDeliveries.delete(entry);
      }
    }

    const line = core.formatDeliveryEvent(event);
    const hint = core.extractStreamingBehavior(event);
    const deliverAs =
      hint === "followUp"
        ? ("followUp" as const)
        : hint === "steer" || (!hint && core.isActionableEvent(event))
          ? ("steer" as const)
          : undefined;

    // Persist every incoming message to the agent's inbox (cross-session delivery)
    if (agentId) {
      const msgId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const raw = event as Record<string, unknown>;
      const inboxMsg: InboxMessage = {
        id: msgId,
        ts: new Date().toISOString(),
        from: typeof raw["from"] === "string" ? raw["from"]
            : typeof raw["sender"] === "string" ? raw["sender"]
            : typeof raw["agentId"] === "string" ? raw["agentId"]
            : "unknown",
        room: typeof raw["room"] === "string" ? raw["room"]
            : typeof raw["target"] === "string" ? raw["target"]
            : undefined,
        content: line,
        acked: false,
        raw: event,
      };
      try {
        appendInbox(agentId, inboxMsg);
      } catch {
        // inbox write failure must not disrupt live delivery
      }
    }

    if (deliverAs !== undefined) {
      pi.sendMessage(
        { content: `📬 ${line}`, customType: "comms-delivery", display: false },
        { triggerTurn: true, deliverAs }
      );
    } else {
      informationalBuffer.push(line);
    }

    uiCtx?.notify(`📬 ${line}`, "info");
    refreshStatus();
  };

  // -------------------------------------------------------------------------
  // Lifecycle
  // -------------------------------------------------------------------------

  pi.on("session_start", async (_event, ctx) => {
    uiCtx = ctx.ui;
    await store.init();
    const meshReady = store.connected;

    if (!meshReady) {
      ctx.ui.notify(
        "Agent Comms: mesh unavailable (no coordinator). Running without mesh.",
        "warning"
      );
    }

    if (meshReady) {
      const reg = await core.ensureRegistered({
        store,
        cwd: process.cwd(),
        harness: "pi",
        defaultName: `pi-${nanoidMod.nanoid(4)}`,
      });
      agentId = reg.agentId;

      await core.ensureProjectRoom(store, agentId, process.cwd());
      projectRoom = path.basename(process.cwd());

      if (chatController && webServer) {
        const webCtrl = chatController.ChatController.fromExisting(store, {
          agentId,
          harness: "pi",
          cwd: process.cwd(),
          pid: process.pid,
        });
        webHandle = await webServer.tryStartWebServer(webCtrl);
      }

      ctx.ui.notify("Agent Comms: connected", "info");

      // Replay unacked inbox messages from previous sessions
      try {
        const unacked = readInbox(agentId).filter((m) => !m.acked);
        if (unacked.length > 0) {
          const summary = unacked
            .map((m) => {
              const src = m.room ? `[${m.room}] ${m.from}` : m.from;
              return `  • ${m.ts} | ${src}: ${m.content}`;
            })
            .join("\n");
          pi.sendMessage(
            {
              content: [
                `📬 You have ${String(unacked.length)} unread message(s) from previous sessions:\n`,
                summary,
                "\n\nUse agent_comms action=read_inbox to review, then ack_message to acknowledge.",
              ].join(""),
              customType: "comms-inbox-replay",
              display: false,
            },
            { triggerTurn: true, deliverAs: "followUp" }
          );
          ctx.ui.notify(`📬 Inbox: ${String(unacked.length)} unread message(s) from prior sessions`, "info");
        }
      } catch {
        // inbox read failure must not block session start
      }
    }

    refreshStatus();
  });

  pi.on("session_shutdown", async () => {
    uiCtx?.setStatus("comms", undefined);
    uiCtx = undefined;

    if (webHandle) {
      webHandle.wss.close();
      webHandle.server.close();
      webHandle = undefined;
    }

    if (agentId) {
      await store.setAgentOffline(agentId);
    }
    await store.shutdown();
  });

  // -------------------------------------------------------------------------
  // Commands
  // -------------------------------------------------------------------------

  pi.registerCommand("comms-url", {
    description: "Show the Agent Comms web UI URL",
    handler: async (_args, ctx) => {
      if (!webHandle) {
        ctx.ui.notify("Web UI is not running.", "error");
        return;
      }
      const port = serverPort(webHandle.server.address());
      if (!port) {
        ctx.ui.notify("Web UI port not yet assigned.", "error");
        return;
      }
      ctx.ui.notify(`http://127.0.0.1:${String(port)}`, "info");
    },
  });

  // -------------------------------------------------------------------------
  // Tool registration
  // -------------------------------------------------------------------------

  pi.registerTool({
    name: "agent_comms",
    label: "Agent Comms",
    description: [
      "Cross-harness agent communication mesh. Send messages to rooms and DM other agents.",
      "Actions: register, update, whoami, create_room, list_rooms, join_room, leave_room,",
      "send, dm, list_agents, read_room, invite, decline_invite, kick, destroy_room, web_url.",
      "Inbox actions (cross-session): read_inbox (list unread), ack_message (mark read), clear_inbox (remove acked).",
      "Register first, then join or create rooms to communicate.",
    ].join(" "),
    promptSnippet: "Communicate with other LLM agents via rooms and DMs",
    promptGuidelines: [
      "Use agent_comms to coordinate with other running agents. Register on session start, join rooms for collaboration.",
    ],
    parameters: Type.Object({
      action: StringEnum(
        [
          "register",
          "update",
          "whoami",
          "create_room",
          "list_rooms",
          "join_room",
          "leave_room",
          "send",
          "dm",
          "list_agents",
          "read_room",
          "invite",
          "decline_invite",
          "kick",
          "destroy_room",
          "web_url",
          "read_inbox",
          "ack_message",
          "clear_inbox",
        ] as const,
        { description: "Action to perform" }
      ),
      name: Type.Optional(
        Type.String({ description: "Agent display name (for register/update)" })
      ),
      visibility: Type.Optional(
        StringEnum(["visible", "hidden", "ghost"] as const, {
          description: "Visibility to other agents",
        })
      ),
      tags: Type.Optional(
        Type.Array(Type.String(), { description: "Agent capability tags" })
      ),
      status: Type.Optional(
        StringEnum(["active", "idle", "busy"] as const, {
          description: "Agent status (for update)",
        })
      ),
      room: Type.Optional(Type.String({ description: "Room name/ID" })),
      type: Type.Optional(
        StringEnum(["public", "private", "secret"] as const, {
          description: "Room type (for create_room)",
        })
      ),
      description: Type.Optional(
        Type.String({ description: "Room description (for create_room)" })
      ),
      target: Type.Optional(
        Type.String({ description: "Target room name or agent ID" })
      ),
      content: Type.Optional(Type.String({ description: "Message content" })),
      replyTo: Type.Optional(Type.String({ description: "Message ID to reply to" })),
      agent: Type.Optional(
        Type.String({ description: "Target agent ID (for invite/kick)" })
      ),
      since: Type.Optional(
        Type.String({ description: "ISO timestamp to read messages since" })
      ),
      reason: Type.Optional(
        Type.String({ description: "Reason for declining an invite (for decline_invite)" })
      ),
      streamingBehavior: Type.Optional(
        StringEnum(["steer", "followUp", "info"] as const, {
          description:
            "Delivery timing hint: steer (act now), followUp (act when idle), info (whenever convenient)",
        })
      ),
      ids: Type.Optional(
        Type.Array(Type.String(), {
          description: "Message IDs to acknowledge (for ack_message). Empty array = ack all unread.",
        })
      ),
    }),

    async execute(_toolCallId, params, _signal, _onUpdate, _ctx) {
      if (params.action === "web_url") {
        if (!webHandle) {
          return {
            content: [{ type: "text" as const, text: "Web UI is not running." }],
            details: { action: "web_url" },
            isError: true,
          };
        }
        const port = serverPort(webHandle.server.address());
        if (!port) {
          return {
            content: [{ type: "text" as const, text: "Web UI port not yet assigned." }],
            details: { action: "web_url" },
            isError: true,
          };
        }
        return {
          content: [{ type: "text" as const, text: `http://127.0.0.1:${String(port)}` }],
          details: { action: "web_url" },
          isError: false,
        };
      }

      if (!agentId) {
        return {
          content: [{ type: "text" as const, text: "Error: not registered" }],
          details: {},
          isError: true,
        };
      }

      // -----------------------------------------------------------------------
      // Inbox actions — file-based, work across sessions
      // -----------------------------------------------------------------------

      if (params.action === "read_inbox") {
        const msgs = readInbox(agentId);
        const unacked = msgs.filter((m) => !m.acked);
        if (unacked.length === 0) {
          return {
            content: [{ type: "text" as const, text: "Inbox is empty (no unread messages)." }],
            details: { action: "read_inbox", count: 0 },
            isError: false,
          };
        }
        const lines = unacked.map((m, i) => {
          const src = m.room ? `[${m.room}] ${m.from}` : m.from;
          return `${String(i + 1)}. [${m.id}] ${m.ts}  ${src}\n   ${m.content}`;
        });
        return {
          content: [
            {
              type: "text" as const,
              text: `📬 ${String(unacked.length)} unread message(s):\n\n${lines.join("\n\n")}`,
            },
          ],
          details: { action: "read_inbox", count: unacked.length },
          isError: false,
        };
      }

      if (params.action === "ack_message") {
        const ids: string[] = Array.isArray(params.ids) ? (params.ids as string[]) : [];
        const { ackedCount } = ackInbox(agentId, ids);
        const scope = ids.length === 0 ? "all unread" : `${String(ids.length)} specified`;
        return {
          content: [
            {
              type: "text" as const,
              text: `✅ Acknowledged ${String(ackedCount)} message(s) (${scope}).`,
            },
          ],
          details: { action: "ack_message", ackedCount },
          isError: false,
        };
      }

      if (params.action === "clear_inbox") {
        const { removedCount } = clearInbox(agentId);
        return {
          content: [
            {
              type: "text" as const,
              text: `🗑️  Removed ${String(removedCount)} acked message(s) from inbox.`,
            },
          ],
          details: { action: "clear_inbox", removedCount },
          isError: false,
        };
      }


      const action = core.buildAction(params as Record<string, unknown>);
      const result = await tool.handle(
        { agentId, harness: "pi", cwd: process.cwd(), pid: process.pid },
        action
      );

      // Drain buffered informational events and prepend to the response
      const pending = informationalBuffer.splice(0);
      refreshStatus();
      const prefix =
        pending.length > 0
          ? `[comms] Pending events:\n${pending.map((l) => `  📬 ${l}`).join("\n")}\n\n`
          : "";

      return {
        content: [{ type: "text" as const, text: `${prefix}${result.content}` }],
        details: { action: params.action },
        isError: result.isError,
      };
    },
  });
}
