# SA Review — Extracted Details

## §1 — Step 2 Architecture Sub-Checks

**2a. Layer boundary check** — does each proposed component sit in the right layer?
- UI / presentation components must not directly access data stores
- Business logic must not live in route handlers or UI components
- External calls must go through a dedicated service/adapter layer

Flag any **layer violation** found in the plan's File Changes section.

**2b. Coupling check** — does this feature increase coupling?
- New dependencies between previously independent modules
- Circular imports introduced by proposed file changes
- A single new file that is imported by 5+ existing modules (God Object risk)

For each coupling concern, record:
```
COUPLING: <module-a> → <module-b>  [reason it's concerning]
```

**2c. Existing architecture fit** — does the plan reuse/extend the right containers/components?
- Cross-check the plan's `## Reuse Table` against the C4 model's container/component ids
- Any plan that adds a NEW container without flagging it in architecture.json is a gap

**2d. Pattern consistency** — do the plan's chosen patterns match what the codebase already uses?
- Read the plan's `## Design Approach / Pattern evaluation` table
- Verify each `APPLY` pattern is consistent with how the same pattern is used elsewhere in the codebase
- Flag `AVOID` violations: if the plan proposes something the evaluation said to avoid

## §2 — Step 4 ADR Shell Block

```bash
# Determine next ADR number
ls docs/decisions/ADR-*.md 2>/dev/null | sort | tail -1 | grep -oE '[0-9]+' | tail -1
# increment by 1, zero-pad to 3 digits
```

Read `adr-template.md` for the ADR markdown template and field-by-field guidance.
