import { badReply, gatewayStatus } from "./logic.ts";
import { setUnreachable } from "./offline.ts";

/** A fetch that fails before any answer (no signal, a server restart) becomes a readable error, marked so a poll keeps it off the screen once. */
export async function send(url: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    setUnreachable(true);
    throw Object.assign(new Error(badReply(0)), { blip: true });
  }
  // The dashboard's own 502s carry JSON; the tunnel's error page does not.
  const gateway = gatewayStatus(res.status) && !(res.headers.get("content-type") ?? "").includes("json");
  setUnreachable(gateway, gateway && res.status === 530);
  return res;
}
