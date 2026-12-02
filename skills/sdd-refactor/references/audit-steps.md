# Phase 1 Audit Steps

## §1 Read Project Store

**BEFORE** analyzing current code, load the project behavior store:

```bash
em refactor brief <files in scope>        # behaviors tied to the scope, with why
em behaviors query --domain <domain>      # every active behavior in a domain (JSON)
```

`em refactor brief` lists active behaviors cited by tests that name or sit beside the scope, plus ledger entries whose text names a scope file.
It is a starting set: also query the domains the scope touches.

This provides the oracle for comparing code vs. documented behaviors.

## §2 Compare Code vs Behaviors

**After** analyzing current code, compare implementation against the active behaviors from the project store:

1. **For each active behavior** in relevant domains (based on scope):
   - Does the code implement this behavior?
   - If NO → **Gap Type 1**: Unimplemented behavior (missing feature or removed without deprecating the behavior)

2. **For each function/module in scope**:
   - Is this behavior documented in the project store?
   - If NO → **Gap Type 2**: Undocumented behavior (code implements something not in spec)

3. **Check cross-feature consistency**:
   - Does this code's behavior contradict any active behavior from other features?
   - If YES → **Gap Type 3**: Behavioral divergence (code drift from spec)

### Report Gaps

Add a **Behavior Gaps** section to `specs/{slug}/refactor.md`.
Read `gap-report-template.md` for gap-type examples (Type 1/2/3) and the "no gaps found" template.

**IMPORTANT**: This is a **READ-ONLY** audit. Do NOT modify the behavior ledger (`specs/behaviors/`) during a refactor. Gaps are reported for follow-up actions only.
