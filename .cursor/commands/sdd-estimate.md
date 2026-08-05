---
name: sdd-estimate
description: Produce a project implementation estimate — per-function CSV with role breakdown and an MD assessment covering dev time (with/without AI tools), AI token cost, assumptions, and risks
---

Produce a structured implementation estimate for a project or feature set.

## Arguments

`$ARGUMENTS` — one of:
- Path to a CSV product breakdown (e.g. `docs/backlog/srs/functions.csv`)
- Path to a tender / SOW / requirements doc (PDF or MD)
- A free-text project description
- Multiple paths separated by space

## What this skill produces

Two files saved to `docs/backlog/srs/estimates/` (or a path you specify):

| File | Purpose |
|------|---------|
| `{slug}-Estimate.csv` | Per-function estimate with role breakdown |
| `{slug}-Assessment.md` | Summary comparison, calendar months, token cost, assumptions, risks |

If two tech stack options are being compared (e.g. Option A and Option B), produce two CSVs and one shared MD.

---

## Step 1 — Parse inputs

Read all provided files. Extract:
- **Function list** — ID, name, description, layer (foundation / public / portal / optional)
- **Tech stack(s)** — if not specified, propose the most common options for the project type and ask
- **Known facts** — confirmed integrations, existing systems, team size, deadlines
- **Unknowns** — mark each as an assumption (A1, A2, …) for the assumptions table

If input is a PDF, DOCX, or PPTX, use the `convert_office` MCP tool (project-hub server) to get the markdown text directly:
```
convert_office({ path: "docs/input/requirements.pdf" })
```

---

## Step 2 — Estimate Dev days per function

For each function row estimate **Dev days with AI tools** and **Dev days without AI tools**.

### Sizing heuristics

| Pattern | With AI | Without AI |
|---------|---------|-----------|
| OOTB / config only (e.g. Strapi built-in field) | 0.5–1 | 0.5–1 |
| Simple CRUD (API + admin UI) | 2–3 | 4–6 |
| Standard CRUD + list + export | 3–4 | 6–8 |
| Integration (external API, bidirectional) | 5–8 | 9–14 |
| Complex custom build (auth, workflow engine, CMS shell) | 8–15 | 15–25 |
| Platform / infra (CI/CD, CDN, monitoring) | 3–6 | 6–12 |
| Optional / AI feature (chatbot, personalisation) | 5–10 | 10–18 |

### AI savings guidance

AI tools (Copilot, Claude Code, Cursor) accelerate:
- Boilerplate: CRUD controllers, DTOs, interfaces (~50–70% faster)
- Test scaffolding (~50–60% faster)
- Component generation from design specs (~50% faster)
- Docs, data mapping, schema generation (~60–70% faster)

AI saves less on:
- External integration debugging (real APIs, non-standard protocols) — ~33–40%
- Security review, penetration testing — minimal
- Infrastructure configuration — ~33%
- Complex business logic and edge cases — ~35–40%

**Average across a full project: ~40–45% saving with AI tools.**

### Stack notes

For each function add a "Stack Notes" column describing the specific implementation approach for each option (e.g. `.NET EF Core + Next.js` vs `Strapi collection type + Next.js ISR`).

---

## Step 3 — Apply role breakdown

Dev days = 40% of total. Derive all other roles from Dev days:

| Role | % of Total | Multiplier on Dev |
|------|-----------|-------------------|
| Dev | 40% | 1.0 (base) |
| QC | 15% | 0.375 |
| BA | 15% | 0.375 |
| Design | 7.5% | 0.1875 |
| DevOps | 7.5% | 0.1875 |
| PM | 15% | 0.375 |
| **Total** | **100%** | **2.5** |

So: `AI-Total = AI-Dev × 2.5`, `Human-Total = Human-Dev × 2.5`

---

## Step 4 — Build the CSV

Header row:
```
Function ID, Function, Description, Stack Notes,
AI-Dev, AI-QC, AI-BA, AI-Design, AI-DevOps, AI-PM, AI-Total,
Human-Dev, Human-QC, Human-BA, Human-Design, Human-DevOps, Human-PM, Human-Total,
AI Savings %, Assumptions / Clarifications Needed
```

For each assumption cell use the format:
- Confirmed facts: plain text
- Assumptions: `⚠️ ASSUME: <statement> (<ref>)`  e.g. `⚠️ ASSUME: CIMS provides REST API (A1)`
- Deferred scope: note it explicitly

Add two TOTALS rows at the bottom:
- `TOTALS (ALL)` — sum of all functions
- `TOTALS (CORE only excl. OPT)` — sum excluding optional/value-add functions

---

## Step 5 — Build the Assessment MD

```markdown
# Estimate: [Project Name]

**Date**: [today]
**Assessed by**: AI
**Sources**: [list input files]

---

## Summary Comparison

[Table: With AI / Without AI totals for each stack option]

### Role Breakdown (Dev 40% · QC 15% · BA 15% · Design 7.5% · DevOps 7.5% · PM 15%)

[Note that Dev days are 40% of total — multiply Dev × 2.5 for full team]
[Table: each role × each option × with/without AI]

### Calendar Months

Calendar = total man-days ÷ team size ÷ 22 working days/month

[Table: 3 team size scenarios × with/without AI × each option]

Note: add ×1.4 overhead for real-world parallelisation (meetings, reviews, blocked deps).

[Adjusted table with ×1.4]

### Effective Window (if tender/deadline given)

[Available dev days from timeline]
[Minimum team size = total man-days ÷ available days, for each option]

---

## AI Token Cost Estimate

### Assumptions
- ~500,000 tokens per Dev day (mix of code gen, review, debugging, docs)
- 70% input / 30% output
- Heavy days (CRUD, boilerplate): ~800K–1.2M tokens
- Medium days (integration, logic): ~300K–500K tokens
- Light days (config, security): ~100K–200K tokens

### Token Volume
[Table: total Dev days with AI, estimated tokens, input/output split, per option]

### Cost by Tool / Model
[Table: Claude Sonnet 5 / Claude Opus 4 / Claude Code Max / GitHub Copilot / Cursor Pro — per option]
Use current model pricing from memory or note to verify.

### ROI Summary
[Table: AI tooling cost, total man-days saved, value of days saved @ blended rate, ROI multiplier]

---

## Clarifications & Assumptions

### Confirmed
[Table: confirmed facts from client/PM input]

### Assumed (⚠️ verify during Discovery)
[Table: ref A1–AN, assumption, impact, what to verify]

### No Longer Blockers
[Table: items initially unknown that are now resolved]

---

## Key Differences Between Stack Options

[Why one option has fewer days — OOTB features, ecosystem, etc.]
[Where the other option wins — performance, enterprise features, team skills]

---

## Risk Assessment

### High Risk
[Table: function/area, risk, mitigation]

### Medium Risk
[Table: function/area, risk, mitigation]

---

## Recommendation

[Which stack, why, conditions under which the other would be better]

---

## Next Steps

[Ordered list: what must happen before development starts]
```

---

## Step 6 — AI chatbot / virtual assistant (if present)

If the function list includes an AI chatbot or virtual assistant, **do not assume scope** — ask the PM or mark as assumption:

- Who are the users? (e.g. customers, staff, students, parents)
- What knowledge base does it draw from? (public site, internal docs, CRM, all of the above)
- What topics are in scope vs explicitly out of scope?
- What is out of scope? (e.g. personal account data, transactional actions)

Add one assumption row per open question in the assumptions table. Only fill in concrete scope once confirmed.

---

## Rules

- Dev days are the BASE — never misrepresent them as total project days
- Always show both "with AI" and "without AI" columns — never just one
- Mark every non-confirmed item as an assumption with a ref code
- Keep CSV formula-free — pre-computed values only (spreadsheet-friendly)
- Calendar month formula must be explicit: `days ÷ team ÷ 22 = X mo`
- Do not invent a tech stack — use what is given or propose two options and label clearly
- If input is vague, list clarifications needed at the top of the MD before estimating
- Totals rows must be at the bottom of the CSV, not inline

When finished, report: paths to all output files, total man-days (with AI / without AI, both options), and the recommended option if comparing.
