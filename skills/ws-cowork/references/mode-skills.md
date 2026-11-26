# Mode 2 — Skills (BA/PM toolkit)

**Purpose:** Direct launcher for targeted BA/PM and delivery skills. No session file needed.
The agent presents a curated menu of skills appropriate to the user's stated goal, then
invokes the chosen skill and returns.

Triggered by: `/ws-cowork skills`, "skills mode", "what skills are available", "BA tools",
"PM tools", "run an estimate", "write the SRS"

## Entry flow

1. If the user already named a task (e.g. "run an estimate for the auth feature"), route directly
   to the matching skill without showing the menu.
2. Otherwise, ask one question: "What do you need to do?" and map the answer to a skill below.
3. Load project rules silently before invoking any skill.

## Available skills by goal

**Requirements & readiness**

| Goal | Skill | When to use |
|------|-------|-------------|
| Check if a doc is ready for the pipeline | `/sdd-intake` | Before any spec/plan work; produces a Clarity Report |
| Resolve open requirements questions | `/sdd-clarify` | After intake; extracts every unclear item into `clarifications.md` |
| Feasibility + integration-risk check | `/sdd-assess` | Before spec when codebase impact is unknown |

**Documents & artifacts**

| Goal | Skill | When to use |
|------|-------|-------------|
| Write a formal SRS (.docx) for a client | `/srs-writer` | BA needs use cases, activity flows, business rules, permission matrix |
| Generate a Product Breakdown Structure workbook | `/product-structure-generator` | Client hands over a feature list; need Layer→Module→Function with man-day estimates |

**Estimation**

| Goal | Skill | When to use |
|------|-------|-------------|
| Effort estimate with role breakdown and token cost | `/sdd-estimate` | Stakeholder needs hours/cost before committing; produces per-function XLSX |

**Architecture**

| Goal | Skill | When to use |
|------|-------|-------------|
| Generate a C4 architecture diagram | `/sdd-architecture` | After plan; produces interactive HTML at all 4 levels |

**Behaviors & testing**

| Goal | Skill | When to use |
|------|-------|-------------|
| Generate the behavior oracle / ledger | `/sdd-behaviors` | After spec; independent oracle for test gen and audits |
| Update individual behaviors manually | `/sdd-behaviors-update` | Correct rules after review |
| Generate manual test cases (Given/When/Then) | `/sdd-testcases` | After spec; QA needs structured scenarios |
| Export test cases to CSV for ITSM | `/sdd-export-tests` | After testcases; import to Jira, TestRail, etc. |

**Quality & metrics**

| Goal | Skill | When to use |
|------|-------|-------------|
| Reconcile task time and token tracking | `/sdd-track` | After an implementation batch; update metrics |
| Sync git timestamps and session tokens | `/sdd-sync-metrics` | After sessions to record actual vs estimated effort |
| Verify every AC maps to real code | `/sdd-ac-verify` | After implement; produces `ac-coverage.md` |
| Full SRS → tasks traceability chain | `/sdd-trace-audit` | Before closing a feature |

## Rules for skills mode

- Present options only when the user hasn't already named a goal.
- Invoke the skill; wait for it to finish; report the outcome.
- If the skill produces an artifact, offer to add it to a cowork session via `session.md`.
