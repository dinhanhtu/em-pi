// Web Push: VAPID identity, subscription store, fan-out with pruning.

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { generateVAPIDKeys, sendNotification } from "web-push";
import { CONFIG_DIR } from "./auth.ts";

export interface Vapid {
  publicKey: string;
  privateKey: string;
}
export interface Subscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export interface PushPayload {
  title: string;
  body: string;
  paneId: string | null;
  tag: string;
}
export type Sender = (sub: Subscription, payload: string) => Promise<unknown>;

function writePrivate(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  chmodSync(file, 0o600);
}

export function loadVapid(dir = CONFIG_DIR): Vapid {
  const file = join(dir, "vapid.json");
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Vapid;
  const keys = generateVAPIDKeys();
  writePrivate(file, keys);
  return keys;
}

export function isSubscription(v: unknown): v is Subscription {
  const s = v as Partial<Subscription> | null;
  return (
    typeof s?.endpoint === "string" &&
    s.endpoint.startsWith("https://") &&
    typeof s.keys?.p256dh === "string" &&
    typeof s.keys?.auth === "string"
  );
}

export class SubscriptionStore {
  private readonly file: string;
  constructor(dir = CONFIG_DIR) {
    this.file = join(dir, "push-subs.json");
  }
  list(): Subscription[] {
    try {
      return JSON.parse(readFileSync(this.file, "utf8")) as Subscription[];
    } catch {
      return [];
    }
  }
  add(sub: Subscription): void {
    writePrivate(this.file, [...this.list().filter((s) => s.endpoint !== sub.endpoint), sub]);
  }
  remove(endpoint: string): void {
    writePrivate(this.file, this.list().filter((s) => s.endpoint !== endpoint));
  }
}

export function makeSender(vapid: Vapid, subject: string): Sender {
  const options = { vapidDetails: { subject, ...vapid }, TTL: 60 * 60 };
  return (sub, payload) => sendNotification(sub, payload, options);
}

/** Sends to every subscription; a 404/410 from the push service drops that subscription. */
export async function sendToAll(
  store: SubscriptionStore,
  send: Sender,
  payload: PushPayload,
): Promise<{ sent: number; pruned: number }> {
  let sent = 0;
  let pruned = 0;
  const body = JSON.stringify(payload);
  await Promise.all(
    store.list().map(async (sub) => {
      try {
        await send(sub, body);
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          store.remove(sub.endpoint);
          pruned++;
        } else {
          console.warn(`push to ${new URL(sub.endpoint).host} failed: ${(err as Error).message}`);
        }
      }
    }),
  );
  return { sent, pruned };
}
