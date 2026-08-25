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

```markdown
# Assessment: [Request Title]

**Requested by**: PM
**Date**: [today]
**Assessed by**: AI (Claude/Gemini)

## Request Summary
[1-2 sentences: what PM asked]

## Findings

### Current State
- What exists in the codebase already
- Relevant modules, files, patterns
- Related past work (from git history or RAG)

### Feasibility
- **Verdict**: ✅ Feasible / ⚠️ Feasible with caveats / ❌ Not feasible
- What makes it possible or blocks it
- Dependencies required

### Integration Analysis (if applicable)
- External tool/API overview
- Compatibility with our stack
- Auth model and configuration needed
- SDK/library recommendation (with version)

### Effort Estimate
- **Size**: S / M / L / XL
- **Rough hours**: [range]
- **Breakdown**: [what each chunk of work is]

### Token Estimate (AI implementation cost)

Use the correction model below — raw estimates from task decomposition are consistently low.

**Step 1: Count tasks per phase** from the expected decomposition.

**Step 2: Apply base tokens per task** (median from 40+ features):

| Phase | Single-stack (Rust, pure-BE, pure-FE) | Full-stack (BE+FE, multi-repo) |
|-------|---------------------------------------|--------------------------------|
| Setup | 5,300 tokens/task | 21,700 tokens/task |
| Foundational | 10,600 tokens/task | 26,700 tokens/task |
| User Stories | 11,600 tokens/task | 21,500 tokens/task |
| Polish/QA | 12,500 tokens/task | 19,200 tokens/task |

**Step 3: Apply multipliers** for known cost factors:

| Factor | Multiplier | When to apply |
|--------|-----------|---------------|
| External API integration | ×3.0 | New third-party service (Jira, Stripe, etc.) |
| Cross-layer story | ×2.0 | Story touches both BE + FE in separate repos |
| Schema migration | ×1.5 | New/altered DB tables or columns |
| Single-layer only | ×1.0 | Story stays in one repo/crate |

**Step 4: Add pipeline overhead** (spec + plan + tasks phases):

| Project type | Pipeline cost |
|--------------|--------------|
| Single-stack | +45,000 tokens |
| Full-stack / multi-repo | +75,000 tokens |

**Step 5: Report total**:
```
Token estimate: ~[N]k tokens
  Pipeline: [X]k
  Implementation: [Y]k ([tasks] tasks × [avg] avg + multipliers)
  Confidence: high/medium/low (based on clarity of requirements)
```

Confidence guide:
- **High**: well-scoped, single-layer, clear acceptance criteria, similar to a past feature
- **Medium**: cross-layer, some unknowns, or first time touching this area
- **Low**: external integration, vague scope, or no precedent in git history — multiply final estimate by 1.5 as buffer

### Risks & Concerns
- Technical risks
- Maintenance burden
- Security considerations
- Performance impact

## Recommendation
[Do it / Don't / Defer / Needs more info from PM]

[If "do it": suggest next step — capture as idea in docs/input/ and run /sdd-feature]
```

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
