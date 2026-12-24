# Steward router: live slice on the phone

## Problem

The trained steward model (SmolLM2-135M, Q4_0 GGUF, llama-server on :11436) only runs in the
offline harness (`model/harness/`). Nothing in `mobile/` calls it: the phone still picks panes,
projects and docs by hand. The docs state it plainly: "The model is not yet wired into em-pi;
nothing has been replayed against a live server or a phone."

## Goal

One live slice: a person types a free message into the phone's send box and the router proposes
where it goes — a pane, a document to show, stats to open, or "nothing fits" — before anything is
sent. The proposal rides the existing confirm gate (steward `sends`): the router never types into
a pane on its own. The slice also starts the data loop: every message plus the human's final
choice is appended to a collection file, because varied real phrasings (not a bigger model) are
what fix the 35 % seed-set score.

## Scope

- `POST /api/router {text}` on the dashboard server: snapshot the world (panes, projects, shown
  skills/tools, docs) from the same stores the steward reads, call llama-server :11436 with the
  per-message grammar, parse the decision, return `{action, target, confidence?}` as a proposal.
- Phone UI: when the send box has no explicit pane, offer "ask the router" and show the proposal
  with a single Confirm; Confirm runs exactly the action the picker would have run.
- Collection: `model/data/live.jsonl` (out of git, like the weights) gets `{ts, text, shown,
  proposed, accepted, edited}` per interaction; the harness can replay it later.
- Degradation: llama-server down, slow (> 1.5 s) or unparseable output → the box behaves exactly
  as today with a one-line "router off" note. No retry storms.
- Doctor/status: the health of :11436 is visible on the phone like other host services.

## Constraints

- The router only reads the world and proposes; sends stay behind the human confirm gate
  (steward-model.md invariant; policy gate regardless of model confidence).
- Phone calls the PC (chosen default); no on-device inference in this slice.
- The grammar (model/steward/grammar.ts) is the only output contract: ids from the snapshot,
  never free text.
- Model weights and collected rows stay out of git; model code lives in `model/`, routes in
  `mobile/`.
- Never regress today's manual flow: with the router off the phone behaves bit-for-bit as before.
- Data caveat is accepted: 84 % on templated dev, 35 % on hand-written seed phrasings; the slice
  is gated as a *proposal* precisely because of this.
