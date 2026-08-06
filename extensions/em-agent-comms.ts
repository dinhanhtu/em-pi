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
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { createRequire } from "node:module";
import * as path from "node:path";
import { Type } from "@sinclair/typebox";
import { StringEnum } from "@earendil-works/pi-ai";
import { homedir } from "node:os";

// ---------------------------------------------------------------------------
// Runtime module loader
// ---------------------------------------------------------------------------

/** Resolve modules from Pi's global npm store, falling back to node resolution. */
function piRequire(specifier: string): unknown {
  const piBase = path.join(homedir(), ".pi", "agent", "npm", "node_modules");
  const r = createRequire(piBase + "/");
  return r(specifier);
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

function loadAgentComms(): {
  core: CommsModules;
  tls: TlsTransportCtor;
  identity: IdentityModule;
  nanoid: NanoidModule;
  webServer: WebServerModule;
  chatController: ChatControllerModule;
} | null {
  try {
    const core = piRequire("agent-comms") as CommsModules;
    const tlsMod = piRequire("agent-comms/dist/core/tls-transport.js") as { TlsTransport: TlsTransportCtor };
    const tls = tlsMod.TlsTransport;
    const identity = piRequire("agent-comms/dist/core/identity.js") as IdentityModule;
    const nanoid = piRequire("agent-comms/dist/core/nanoid.js") as NanoidModule;
    const webServer = piRequire(
      "agent-comms/dist/bridges/user/web/server.js"
    ) as WebServerModule;
    const chatController = piRequire(
      "agent-comms/dist/bridges/user/controller.js"
    ) as ChatControllerModule;
    return { core, tls, identity, nanoid, webServer, chatController };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Extension factory
// ---------------------------------------------------------------------------

export default function (pi: ExtensionAPI) {
  const mods = loadAgentComms();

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
  let uiCtx: { notify(msg: string, level: string): void; setStatus(key: string, value: string | undefined): void } | undefined;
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

      const webCtrl = chatController.ChatController.fromExisting(store, {
        agentId,
        harness: "pi",
        cwd: process.cwd(),
        pid: process.pid,
      });
      webHandle = await webServer.tryStartWebServer(webCtrl);

      ctx.ui.notify("Agent Comms: connected", "info");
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
