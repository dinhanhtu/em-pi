# Behavior Gap Report Template

Used by `sdd-refactor` Phase 1 audit. Add a `## Behavior Gaps` section to
`specs/{slug}/refactor.md` using one of the formats below.

---

## When gaps are found

```markdown
## Behavior Gaps

### Gap Type 1: Unimplemented Behaviors (documented but not in code)

- **BH-023** (business-logic, P2): System generates monthly report on last day of month
  - **Impact**: Code does not implement this behavior
  - **Follow-up**: Run `/sdd-fix` to implement missing behavior OR `/sdd-behaviors-update deprecate BH-023` if no longer needed

### Gap Type 2: Undocumented Behaviors (code implements but not documented)

- **Function**: `calculateDiscount()` in `pricing.js`
  - **Behavior**: Applies 10% discount for orders over $100
  - **Impact**: No behavior entry exists for this rule
  - **Follow-up**: Run `/sdd-behaviors-update add` to document this behavior

### Gap Type 3: Behavioral Divergence (code contradicts active behavior)

- **BH-089** (auth, P1): System locks account after 5 failed login attempts
  - **Code**: Currently locks after 3 attempts (in `auth/login.js:45`)
  - **Impact**: Code behavior contradicts spec
  - **Follow-up**: Run `/sdd-fix` to align code with spec OR update spec if intentional

## Follow-up Actions

- [ ] `/sdd-fix` for unimplemented BH-023
- [ ] `/sdd-behaviors-update add` for `calculateDiscount()` rule
- [ ] `/sdd-fix` for auth lock mismatch
```

---

## When no gaps are found

```markdown
## Behavior Gaps

None — all active behaviors are implemented and all code behaviors are documented.
```
