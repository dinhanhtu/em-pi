// The omp extension and the claude hook (scripts/em-tell.ts) ask the dashboard the same way: POST /api/tell.
import { loadToken } from "./em-mobile-notify.ts";

export type TellAnswer =
  | { kind: "none" | "self" }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "match"; paneId: string; name: string; text: string; sent: boolean }
  | { kind: "error"; error: string };

/**
 * What the dashboard makes of `text` typed in pane `from`; with `send` a matched command is typed into its pane now, else it
 * is sent only when the person turned on "send without asking". Null when there is no dashboard to ask (no token, not running):
 * the words are then left for the agent as they were typed.
 */
export async function askTell(text: string, from: string | undefined, send: boolean, env: Record<string, string | undefined> = process.env): Promise<TellAnswer | null> {
  const token = loadToken(env);
  if (!token) return null;
  const base = env.MOBILE_DASHBOARD_URL ?? "http://127.0.0.1:4790";
  try {
    const res = await fetch(`${base}/api/tell`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ text, from, send }),
      signal: AbortSignal.timeout(8000), // a send checks the target pane's screen first
    });
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) return { kind: "error", error: typeof body === "object" && body !== null && "error" in body && typeof body.error === "string" ? body.error : `dashboard answered ${res.status}` };
    return body as TellAnswer;
  } catch {
    return null;
  }
}
