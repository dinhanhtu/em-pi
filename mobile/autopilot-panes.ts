// The same rules for an agent session in a tmux pane that is blocked on an omp `ask` form: when every question in it has a
// recommended option (or is a commit-and-push), answer it through the route the phone's own answer button uses, so the form is
// checked against the screen before any key is sent. Anything else stays for a person and is logged once.

import { currentAsk, handleAsk } from "./ask-routes.ts";
import { decide, skipsProject, type Decision } from "./autopilot-rules.ts";
import type { AutopilotWatch } from "./autopilot-watch.ts";
import { resolveOmpTargets } from "./detect.ts";
import type { Resolved } from "./screen.ts";
import { listPanes } from "./panes.ts";

type Fields = NonNullable<Awaited<ReturnType<typeof currentAsk>>>["form"]["fields"];

/** What it would pick, for the log, where it will not: the recommended option of each question, else its first. */
function suggestion(fields: Fields): string {
  const picks = fields.flatMap((f) => {
    const o = f.options.find((x) => /\(recommended\)/i.test(x.label) && !x.disabled) ?? f.options.find((x) => !x.disabled);
    return o ? [o.label.replace(/\s*\(recommended\)/i, "")] : [];
  });
  return picks.length ? `; suggested: ${picks.join(" / ")}` : "";
}

export function paneAsks(token: string | null): (w: AutopilotWatch) => Promise<void> {
  return async (w) => {
    const panes = await listPanes();
    const targets = await resolveOmpTargets(panes);
    const open = new Set<string>();
    for (const pane of panes) {
      const target = targets.get(pane.paneId);
      if (!target) continue;
      const ask = await currentAsk({ paneId: pane.paneId, pane, target, agent: "omp" } as Resolved);
      if (!ask || (!ask.form.fields.length && !ask.form.deck)) continue;
      const key = `p:${pane.paneId}:${ask.id}`;
      open.add(key);
      if (!w.due(key) || !w.fresh(key)) continue; // a person gets the wait time first
      if (ask.form.deck) {
        w.leave(key, { source: "pane" as const, id: pane.paneId, title: ask.form.deck.intro || ask.form.deck.cards[0]?.body || "Card deck", why: "a swipe deck needs a person: answer it in the pane or terminal" });
        continue;
      }
      const title = ask.form.fields.map((f) => f.question).join(" / ");
      const entry = { source: "pane" as const, id: pane.paneId, title };
      if (skipsProject(w.settings, pane.cwd)) {
        w.leave(key, { ...entry, why: "you told autopilot to leave this project to you" });
        continue;
      }
      if (!ask.form.supported || ask.form.fields.some((f) => f.text)) {
        w.leave(key, { ...entry, why: `the form needs typing or something a tap cannot fill in: answer it in the terminal${suggestion(ask.form.fields)}` });
        continue;
      }
      const decisions: Decision[] = ask.form.fields.map((f) =>
        decide({ title: f.question, options: f.options.flatMap((o, i) => (o.disabled ? [] : [{ id: String(i), label: o.label }])), multi: f.multi, min: f.multi ? 0 : 1 }, w.settings),
      );
      const left = decisions.find((d) => d.kind === "leave");
      if (left || decisions.some((d) => d.kind !== "choose")) {
        w.leave(key, { ...entry, why: `${left?.why ?? "a question needs a typed answer"}${suggestion(ask.form.fields)}` });
        continue;
      }
      const chosen = decisions as Extract<Decision, { kind: "choose" }>[];
      const url = new URL(`http://localhost/api/panes/${encodeURIComponent(pane.paneId)}/ask`);
      const req = new Request(url.href, { method: "POST", headers: { authorization: `Bearer ${token ?? ""}`, "content-type": "application/json" }, body: JSON.stringify({ id: ask.id, answers: chosen.map((d) => d.ids.map(Number)) }) });
      const res = await handleAsk(req, url, token);
      const ok = res?.ok === true;
      if (ok) w.note({ ...entry, action: "answered", answer: chosen.map((d) => d.labels.join(", ")).join(" / "), why: chosen[0]!.why });
      else w.leave(key, { ...entry, why: `could not answer it from here: ${((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? "no reply"}` });
    }
    w.settle("p:", open);
  };
}
