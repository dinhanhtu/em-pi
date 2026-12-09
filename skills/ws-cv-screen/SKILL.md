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
Read PDFs/DOCX with `em convert <file>` (or the `read` tool); never summarise from filenames.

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

For every `partial`, `claimed`, or gate-adjacent criterion write 1–2 interview probes. See `references/probe-bank.md` §1 (JD area, probe pattern, strong answer must contain; sourced from `jq .engineering_principles .em-sdd/rules.json`).
Each probe lists the **follow-up that exposes a keyword-only answer** ("what did that cost you / what broke / what would you do differently").

## Step 4 — Write the scorecard

Save `docs/hiring/<role-slug>/<candidate-id>-screen.md` (use an id, not the name). Follow the 7-section format in `references/scorecard-format.md` §2 (Recommendation, Gates table, Core/Supporting/Nice-to-have table, Cross-check failures, Probes, Not visible on paper, Assumed).

Chat reply: the recommendation, the failed gates (if any), and the file path. Nothing else.

## Batch mode

For several CVs, screen each independently into its own file, then write `docs/hiring/<role-slug>/summary.md`
with one row per candidate (id, recommendation, failed gates, top-2 probes). Do not rank candidates against each
other from the rubric alone; list differences in evidence and leave ranking to the human.

## Learnings

If the human overrides a recommendation, ask why in one line and `em record-learning --skill ws-cv-screen --signal friction --content "…"` the criterion and the signal
that was misjudged so the rubric improves.
