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
