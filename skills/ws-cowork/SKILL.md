---
name: ws-cowork
description: Co-worker hub with three modes — cowork (informal day-to-day work with session persistence), skills (BA/PM single-skill launcher for estimate, intake, SRS, behaviors, testcases, etc.), and plan (pipeline orchestration for sdd-feature, sdd-workflow, sdd-epic, and the spec→tasks chain). Load on resume/continue/what are we doing, or checkpoint/wrap up, or when the user asks for BA/PM skills, or wants to plan/spec a feature.
---

# ws-cowork

Three modes covering the full range of informal and structured work.
Invoke as `/ws-cowork [mode]`. Mode defaults to **cowork** when omitted.

| Invocation | Mode | Purpose | Detail |
|---|---|---|---|
| `/ws-cowork` (default) | Cowork | Day-to-day informal work; session persistence | read `references/mode-cowork.md` |
| `/ws-cowork skills` | Skills | BA/PM skill launcher | read `references/mode-skills.md` |
| `/ws-cowork plan` | Plan | SDD pipeline orchestration | read `references/mode-plan.md` |

Read the matching file immediately on invocation; it contains the full mode spec.

## Cross-mode rules

- **Project rules load silently on every entry.** Always. Before any other action.
- **Security signals jump the queue in all modes.** Surface immediately; do not defer.
- **Session file is cowork-only.** Skills mode and plan mode do not write `session.md`
  unless a cowork session is already active, in which case they update it post-handoff.
- **Mode switching is allowed mid-conversation.** "Switch to plan mode" or "skills mode
  now" is a valid command; re-run entry flow for the new mode.
- **Do not invent scope.** Never start work that wasn't requested. Capture it and confirm.
