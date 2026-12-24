// Asks a llama.cpp server for the decision. The grammar limits the answer to the panes, projects, docs and shown candidates of
// this one message, so what comes back is parsed by parseDecision rather than trusted. Temperature 0: the same message in the
// same workspace must give the same answer.

import type { World } from "./decision.ts";
import { grammarFor } from "./grammar.ts";
import { buildShown } from "./prompt.ts";
import type { Index } from "./retrieve.ts";

const MAX_TOKENS = 160;

export async function askModel(url: string, message: string, w: World, ix?: Index, post: typeof fetch = fetch): Promise<unknown> {
  const { prompt, shown } = buildShown(message, w, ix);
  const res = await post(`${url}/completion`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt, grammar: grammarFor(w, shown), temperature: 0, n_predict: MAX_TOKENS, cache_prompt: true }),
  });
  if (!res.ok) throw new Error(`the model server answered ${res.status}`);
  const { content } = (await res.json()) as { content: string };
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}
