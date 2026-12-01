---
name: ws-cv-screen
description: "Screen a CV against a job description with an evidence-quoting rubric and generate interview probes that test the claims. Builds the rubric from the JD (default: Product Engineer) and reuses engineering_principles from .em-sdd/rules.json as the probe bank. Recommends advance / probe / decline; never decides. Trigger: screen this CV, CV against JD, does this candidate meet the JD, rate a resume, interview questions for a candidate."
tags: [hiring, cv, jd, screening, interview]
---

# ws-cv-screen

Screen one or more CVs against one JD. Output is a scorecard a human hiring manager decides from.

## Inputs

`$ARGUMENTS`: a JD path (PDF/DOCX/MD) and one or more CV paths. If the JD is missing, ask for it. If it is the
Product Engineer JD, use `rubric-product-engineer.md` in this folder; otherwise build a rubric first (below).
Read PDFs/DOCX with the `convert_office` MCP tool (or the `read` tool); never summarise from filenames.

## Hard rules

1. **Evidence or it did not happen.** Every criterion verdict quotes the CV text (short, verbatim) and its location
   (section / role / date). No quote → `not evidenced`, never `met`.
2. **A keyword is not experience.** "Kubernetes", "SOLID", "microservices" in a skills list with no role, scale,
   decision, or outcome is `claimed`, not `met`. The JD says these are "working knowledge, not résumé keywords".
3. **Recency and depth gates are literal.** Check the JD's numbers exactly (years of experience, "within the last
   12 months", "personally designed, not just worked in"). Compute dates from the CV; show the arithmetic.
4. **Ignore protected and irrelevant attributes.** Do not use or mention name, gender, age, photo, nationality,
   marital status, school prestige, or employment gaps as a factor. If the CV contains them, skip silently.
5. **Recommend, never decide.** Verdict is `advance`, `probe`, or `decline (gate: <id>)`. A decline is allowed only
   on a hard gate that is `not evidenced` AND cannot be probed in one interview question; otherwise `probe`.
6. **State what the CV cannot show.** Behaviours the JD cares about (async writing, ownership, judgement under
   ambiguity) are only partly visible on paper; list them as `probe`, do not score them from tone.
7. Do not infer. Quote or mark `[INFERENCE]`.

## Step 1 — Build or load the rubric

If no rubric file exists for this JD, derive it:
- **Gates**: requirements phrased as must / "non-negotiable" / numeric thresholds. Each gets an id `G-n`.
- **Core**: the repeated emphasis in the JD (what it says it "holds a high bar" on). Each `C-n`, weight 3.
- **Supporting**: other "Job Requirements" bullets, `S-n`, weight 2. **Nice to have**: `N-n`, weight 1.
- For every criterion write: the exact JD wording, what *strong*, *partial* and *weak* evidence looks like, and
  the red flag. Save to `docs/hiring/<role-slug>/rubric.md` so the next candidate reuses it.

## Step 2 — Score each criterion

Per criterion: `met` (specific, recent, owned) · `partial` (present but shallow/old/team-only) · `claimed`
(keyword only) · `not evidenced` · `contradicted`. Include `evidence: "<quote>" (<where>)` and one line of reasoning.

Then run these cross-checks and list any that fail:
- **Timeline consistency**: overlapping roles, tenure vs claimed years, technology used before it existed/was stable.
- **Ownership language**: "designed / owned / led" vs "contributed / assisted / participated". Count them per role.
- **Scale and outcome**: numbers (traffic, services, team, latency, cost, revenue). Absent numbers = `partial` at best.
- **Go recency**: the JD asks for production Go within the last 12 months; side projects and tutorials do not count.
- **AI-first**: a named agent tool plus a concrete workflow (specs, skills, review discipline), not "uses Copilot".

## Step 3 — Probes

For every `partial`, `claimed`, or gate-adjacent criterion write 1–2 interview probes. Draw from
`jq .engineering_principles .em-sdd/rules.json` so the bar matches how this team reviews code:

| JD area | Probe pattern | Strong answer must contain |
|---|---|---|
| SOLID / design | "Here is a handler that parses, queries and formats. What breaks at 10x and how do you split it?" (SOLID-S, CA-3) | one reason to change, thin handler, use case, port at the consumer |
| Clean Architecture | "Where does the DB driver import live, and why can't the domain see it?" (CA-1, SOLID-D) | dependency rule, composition root, how it is tested without a DB |
| Over-abstraction | "When did you refuse an interface/layer an agent proposed?" (proportionality) | named second implementation or test seam, or the deletion |
| Microservices | "Walk the boundary you drew. Who owns the data? What fails when service B is slow?" (distributed_design) | context, data ownership, timeout/retry/idempotency, what they would change |
| Monolith judgement | "When would you not split this?" | a real force list, not fashion |
| Data | "Add a NOT NULL column to a 200M-row table with zero downtime." (data_modeling.safe_migrations) | expand/contract, batched backfill, CONCURRENTLY, rollback |
| REST | "Design retry-safe `POST /payments`." (api_design.idempotency) | Idempotency-Key, replay result, error contract |
| Testing | "A bug was fixed. Show me the test that proves it." (testing.bug_fix_requires_repro) | fails before / passes after, no mock echo, coverage as a floor |
| AI-first | "Tell me about plausible-but-wrong agent code: how you caught it and which fundamental caught it." | a specific defect, the principle/test that caught it, what they changed in their guardrails |
| Ownership | "A metric disagreed with your plan after release. What did you do?" (product_mindset.close_the_loop) | instrumentation, rollback or rewrite of own work |
| Async | "Write the 5-line decision note you'd leave for a colleague who is asleep." | context, options, choice, reason, next step |

Each probe lists the **follow-up that exposes a keyword-only answer** ("what did that cost you / what broke / what
would you do differently").

## Step 4 — Write the scorecard

Save `docs/hiring/<role-slug>/<candidate-id>-screen.md` (use an id, not the name). Sections, in order:

1. **Recommendation** — `advance | probe | decline (gate: G-n)` and the two facts that drive it.
2. **Gates table** — id, requirement (JD words), verdict, evidence quote, where.
3. **Core / Supporting / Nice-to-have table** — same columns, plus weight. Weighted score is shown **only** as
   `met-weight / total-weight` per tier, never a single number that hides a failed gate.
4. **Cross-check failures**.
5. **Probes** — grouped by criterion, each with its follow-up.
6. **Not visible on paper** — items to assess live.
7. **Assumed** — every assumption as `Assumed: X — say otherwise and I change it`.

Chat reply: the recommendation, the failed gates (if any), and the file path. Nothing else.

## Batch mode

For several CVs, screen each independently into its own file, then write `docs/hiring/<role-slug>/summary.md`
with one row per candidate (id, recommendation, failed gates, top-2 probes). Do not rank candidates against each
other from the rubric alone; list differences in evidence and leave ranking to the human.

## Learnings

If the human overrides a recommendation, ask why in one line and `em record-learning --skill ws-cv-screen --signal friction --content "…"` the criterion and the signal
that was misjudged so the rubric improves.
