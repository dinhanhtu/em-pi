## UI Stub Audit (run when prototype/HTML/design-reference exists)

Before listing file changes, scan every UI component in the prototype or design-reference for
**stubbed or placeholder content** — hardcoded strings like "No X data", empty states, static mock
rows, or components that render without fetching real data.

Common stub signals to search for:
- Static text: `"No X data"`, `"Coming soon"`, `"—"`, `"N/A"`, `"0"` hardcoded in JSX/HTML
- Hardcoded fallback values: `const assignedHours = 8` (ignoring real data)
- Empty component bodies: a tab/panel that just renders a placeholder `<div>`
- Mock data imported at the top of a component file
- `// TODO: fetch real data` comments
- A UI section visible in the prototype that has no corresponding API call in the codebase

For each stub found, record in `plan.md` under a `## UI Stubs` section:

| Component | Stub signal | Backend extension needed | FE wiring needed |
|-----------|-------------|--------------------------|------------------|
| DetailTab | renders "No data" unconditionally | add `detail` field to GET `/api/resource/:id` | replace hardcoded text with `data.detail` |
| SummaryGrid | hardcoded `total = 0` | no (already returned by existing endpoint) | read `response.total` instead |
| StatsPanel | `const capacity = 8` default, ignores DB | none (add query in existing endpoint) | consume `cell.capacityHours` from hook |

- **Stub signal**: the exact text or pattern that reveals the stub (quoted string, constant, empty body).
- **Backend extension**: the specific endpoint/query to add or extend. Write "none" only when the endpoint already returns the needed data.
- **FE wiring**: the component + hook change needed to consume real data instead of the stub.

Each stub row becomes a mandatory pair of tasks in `sdd-tasks` (BE + FE). A plan that touches a UI
component with a known stub but omits the data-wiring tasks is **incomplete** — the validate gate
will warn and reviewers should block it.

Also scan prototype data and constants for **business rules** embedded in sample data or JS variables:
- Hard limits (e.g., max hours/day, max percentage, minimum threshold)
- Default/fallback values used when no real record exists
- Derived calculations (e.g., percentage from ratio, bar width from hours)

Record each business rule with its source (file:line or variable name) in the plan's **Complexity
Tracking** section so implementers enforce them consistently in code, not by guessing from visuals.
