# Clarifications — resolved audit trail (008-steward-router-live)

All items resolved 2026-12-25 by the owner (ask form: every recommendation approved).

- B-1: Route is offered only on the paneless global send box; an open pane keeps its explicit target.
- B-2: a model call over the 2.5 s budget resolves as "no proposal" immediately; the late answer is
  discarded, never shown, and is still collected as a timeout row.
- C-1: llama-server on :11436 is host infrastructure — `llama-router.service` (systemd, NixOS host
  config, outside this repo) owns it; em-pi only health-probes and degrades. No spawning from the
  dashboard.
- C-2: this slice only appends rows to `model/data/live.jsonl` (gitignored, capped); the weekly
  replay/report loop is a separate later feature.
- D-1: the proposal renders on the existing steward confirm card (single Confirm/Cancel), not a new
  component.
