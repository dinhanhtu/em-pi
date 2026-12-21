import { badReply, gatewayStatus } from "./logic.ts";
import { send } from "./send.ts";
import { savedTime, setOffline } from "./offline.ts";
import { reportRequest } from "./usage.ts";

/** The tunnel's error page while the dashboard is down; the dashboard's own 502s carry a JSON body with its words. */
const gatewayPage = (res: Response): boolean => gatewayStatus(res.status) && !(res.headers.get("content-type") ?? "").includes("json");

/** The JSON body of an answer; a page or an empty reply (a proxy error, an app older than the server) becomes a readable error. */
async function readBody<T>(res: Response): Promise<T & { ok?: boolean; error?: string }> {
  if (!(res.headers.get("content-type") ?? "").includes("json")) throw Object.assign(new Error(badReply(res.status)), { blip: gatewayPage(res) });
  return (await res.json()) as T & { ok?: boolean; error?: string };
}

export async function get<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await send(url, signal ? { signal } : undefined);
  setOffline(savedTime(res.headers));
  reportRequest("GET", url, res.status, gatewayPage(res));
  if (res.status === 401) {
    location.reload(); // token cookie expired: the server answers with the sign-in page
    throw new Error("unauthorized");
  }
  const body = await readBody<T>(res);
  if (body.ok === false) throw Object.assign(new Error(body.error ?? "Request failed"), { status: res.status });
  return body;
}

export async function post<T = { ok: boolean }>(url: string, data?: unknown): Promise<T> {
  const res = await send(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  reportRequest("POST", url, res.status, gatewayPage(res));
  const body = await readBody<T>(res);
  if (body.ok === false) throw Object.assign(new Error(body.error ?? "Request failed"), { status: res.status });
  return body;
}

/** Sends one file as the raw request body; the server tells the format from its bytes. */
export async function upload<T>(url: string, file: Blob): Promise<T> {
  const res = await send(url, { method: "POST", headers: { "content-type": file.type || "application/octet-stream" }, body: file });
  if (res.status === 401) {
    location.reload();
    throw new Error("unauthorized");
  }
  const body = await readBody<T>(res);
  if (body.ok === false) throw new Error(body.error ?? "Upload failed");
  return body;
}

export async function del<T = { ok: boolean }>(url: string): Promise<T> {
  const res = await send(url, { method: "DELETE" });
  const body = await readBody<T>(res);
  if (body.ok === false) throw new Error(body.error ?? "Request failed");
  return body;
}

export async function put<T = { ok: boolean }>(url: string, data: unknown): Promise<T> {
  const res = await send(url, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const body = await readBody<T>(res);
  if (body.ok === false) throw new Error(body.error ?? "Request failed");
  return body;
}
