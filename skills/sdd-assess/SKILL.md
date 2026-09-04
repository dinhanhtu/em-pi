---
name: sdd-assess
description: Investigate codebase for PM questions — feasibility, integration, tech debt, effort estimates
tags: [sdd, assessment, feasibility, pm]
---

Assess a PM request by investigating the codebase and producing a structured report.

## Instructions

1. Use `search_project` to find relevant code, patterns, and existing implementations related to the request
2. Use `mcp_run` to read specific files, run `grep`, `find`, or `tree` for deeper investigation
3. If the request involves an external tool/API, use `WebFetch` or web search to check:
   - Official documentation and API compatibility
   - SDK/library availability for our stack (Node.js ESM)
   - Authentication model, pricing, rate limits
4. Use `mcp_run` to read the constitution: `cat specs/constitution.md`

## PM Request

$ARGUMENTS

The request may be:
- Plain text question ("can we integrate Stripe?", "do we have multi-tenant support?")
- A file path to a client document (`docs/input/client-request.md`)
- A description of a tech task to evaluate

## Investigation Workflow

### Step 1: Parse the Request

Extract from the PM's request:
- **What they want to know** (feasibility? effort? current state? integration path?)
- **Scope** (specific module? whole system? external dependency?)
- **Urgency cues** (quick check vs. deep dive)

### Step 2: Codebase Investigation

1. `search_project` for keywords from the request
2. `mcp_run` to inspect matching files — look for:
   - Existing implementations that overlap with the request
   - Extension points / plugin patterns that could accommodate it
   - Hard constraints (architecture, dependencies, performance)
   - Tech debt or blockers in the relevant area
3. Check `git log --oneline -20 -- {relevant-paths}` for recent changes

### Step 3: External Research (if integration question)

If the request involves an external tool, API, or service:
1. Search web for the tool's official docs
2. Check compatibility with our stack:
   - Node.js ESM support?
   - Dependencies it would pull in?
   - Auth model (API key, OAuth, webhook)?
3. Look for existing community integrations or examples
4. Note any licensing concerns

### Step 4: Write Assessment Report

Save to `specs/{slug}/assessment.md` (derive slug from request, e.g. `assess-stripe-integration`):

Read `.claude/skills/sdd-assess/assessment-template.md` for the full `assessment.md` report template with all sections.

## Output Mode

Choose based on input format:

- **Plain text question** → produce the full `specs/{slug}/assessment.md` report (template above)
- **Document with inline questions** (file path given, questions embedded in the doc) → answer directly in the document: append your answer below each question line, keeping the original text intact. Save the annotated file back to the same path (or a copy at `specs/{slug}/assessment.md` if the original shouldn't be modified).
- **Step-by-step guide request** (PM asks "how to do X" or "guide for Y") → produce a `specs/{slug}/guide.md` with:
  1. Numbered steps, each with a clear action and expected result
  2. Screenshots at key steps: use `mcp_run` or browser tools to capture the UI state, or describe exactly what the user should see (annotate with `![Step N: description](path-to-screenshot.png)`)
  3. If you can take screenshots (via puppeteer/browser MCP), capture them to `specs/{slug}/images/` and embed in the guide
  4. If you cannot take screenshots, insert placeholder image references with detailed alt-text describing the expected UI state so the PM can verify visually

When answering inline, keep responses concise and evidence-backed — no boilerplate headers, just the answer following the question.

## Rules

- **Search before concluding** — always verify claims against actual code, not assumptions
- Be honest about uncertainty — if you can't determine something, say so
- Keep the report concise and PM-readable — no unnecessary code dumps
- Include file paths as evidence for claims (e.g., "auth middleware at `server/internal/routes/auth.js:45`")
- If the request is too vague, list what clarifications you'd need from PM at the top of the report
- If the assessment reveals an actionable feature, suggest capturing it in `docs/input/` for the full pipeline
- Don't implement anything — this is investigation only

When finished, report: the assessment file path (or "answered inline"), verdict (feasible/not/caveats), and effort estimate.
