export async function get<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (res.status === 401) {
    location.reload(); // token cookie expired: the server answers with the sign-in page
    throw new Error("unauthorized");
  }
  const body = (await res.json()) as T & { ok?: boolean; error?: string };
  if (body.ok === false) throw new Error(body.error ?? "Request failed");
  return body;
}

export async function post<T = { ok: boolean }>(url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const body = (await res.json()) as T & { ok?: boolean; error?: string };
  if (body.ok === false) throw new Error(body.error ?? "Request failed");
  return body;
}
