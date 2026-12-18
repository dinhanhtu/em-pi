// The same rules for an agent session in a tmux pane that is blocked on an omp `ask` form: when every question in it has a
// recommended option (or is a commit-and-push), answer it through the route the phone's own answer button uses, so the form is
// checked against the screen before any key is sent. Anything else stays for a person and is logged once.

import { currentAsk, handleAsk } from "./ask-routes.ts";
import { decide, type Decision } from "./autopilot-rules.ts";
import type { AutopilotWatch } from "./autopilot-watch.ts";
import { resolveOmpTargets } from "./detect.ts";
import type { Resolved } from "./screen.ts";
import { listPanes } from "./panes.ts";

export function paneAsks(token: string | null): (w: AutopilotWatch) => Promise<void> {
  return async (w) => {
    const panes = await listPanes();
    const targets = await resolveOmpTargets(panes);
    for (const pane of panes) {
      const target = targets.get(pane.paneId);
      if (!target) continue;
      const ask = await currentAsk({ paneId: pane.paneId, pane, target, agent: "omp" } as Resolved);
      if (!ask || (!ask.form.fields.length && !ask.form.deck) || !w.fresh(`p:${pane.paneId}:${ask.id}`)) continue;
      if (ask.form.deck) {
        w.note({ source: "pane" as const, id: pane.paneId, title: ask.form.deck.intro || ask.form.deck.cards[0]?.body || "Card deck", action: "left", why: "a swipe deck needs a person: answer it in the pane or terminal" });
        continue;
      }
      const title = ask.form.fields.map((f) => f.question).join(" / ");
      const entry = { source: "pane" as const, id: pane.paneId, title };
      if (!ask.form.supported || ask.form.fields.some((f) => f.text)) {
        w.note({ ...entry, action: "left", why: "the form needs typing or something a tap cannot fill in: answer it in the terminal" });
        continue;
      }
      const decisions: Decision[] = ask.form.fields.map((f) =>
        decide({ title: f.question, options: f.options.flatMap((o, i) => (o.disabled ? [] : [{ id: String(i), label: o.label }])), multi: f.multi, min: f.multi ? 0 : 1 }, w.settings),
      );
      const left = decisions.find((d) => d.kind === "leave");
      if (left || decisions.some((d) => d.kind !== "choose")) {
        w.note({ ...entry, action: "left", why: left?.why ?? "a question needs a typed answer" });
        continue;
      }
      const chosen = decisions as Extract<Decision, { kind: "choose" }>[];
      const url = new URL(`http://localhost/api/panes/${encodeURIComponent(pane.paneId)}/ask`);
      const req = new Request(url.href, { method: "POST", headers: { authorization: `Bearer ${token ?? ""}`, "content-type": "application/json" }, body: JSON.stringify({ id: ask.id, answers: chosen.map((d) => d.ids.map(Number)) }) });
      const res = await handleAsk(req, url, token);
      const ok = res?.ok === true;
      w.note({
        ...entry,
        action: ok ? "answered" : "left",
        ...(ok && { answer: chosen.map((d) => d.labels.join(", ")).join(" / ") }),
        why: ok ? chosen[0]!.why : `could not answer it from here: ${((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "no reply"}`,
      });
    }
  };
}
