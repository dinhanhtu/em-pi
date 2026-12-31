import { usePoll } from "../hooks.ts";
import type { Entry } from "../types.ts";

const CLIP = 320;
// Tool calls and results fill a page quickly; this many entries is enough to find a prompt and a reply near the end.
const TAIL = 40;

const clip = (t: string): string => {
  const flat = t.trim();
  return flat.length > CLIP ? `${flat.slice(0, CLIP).trimEnd()}\u2026` : flat;
};

const last = (entries: Entry[], kind: Entry["kind"]): Entry | undefined => {
  for (let i = entries.length - 1; i >= 0; i--) if (entries[i]!.kind === kind && entries[i]!.text.trim()) return entries[i];
  return undefined;
};

/** The end of a session without leaving the list: its last prompt and last reply, read once when the card opens. */
export function SessionPreview({ id }: { id: string }) {
  const page = usePoll<{ entries: Entry[] }>(`/api/sessions/${encodeURIComponent(id)}?limit=${TAIL}`);
  if (page.error) return <div className="session-preview sub">Could not read this session: {page.error}</div>;
  if (!page.data) return <div className="session-preview sub">Reading{"\u2026"}</div>;
  const prompt = last(page.data.entries, "user");
  const reply = last(page.data.entries, "assistant");
  if (!prompt && !reply) return <div className="session-preview sub">Nothing to show yet.</div>;
  return (
    <div className="session-preview">
      {prompt && <p><b>You</b> {clip(prompt.text)}</p>}
      {reply && <p><b>Agent</b> {clip(reply.text)}</p>}
    </div>
  );
}
