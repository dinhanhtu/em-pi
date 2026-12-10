import { badReply } from "./logic.ts";

/** A fetch that fails before any answer (no signal, a server restart) becomes a readable error, marked so a poll keeps it off the screen once. */
export async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw Object.assign(new Error(badReply(0)), { blip: true });
  }
}
