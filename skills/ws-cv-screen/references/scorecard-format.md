## §2 — Scorecard sections (Step 4 output format)

Sections in order inside `docs/hiring/<role-slug>/<candidate-id>-screen.md`:

1. **Recommendation** — `advance | probe | decline (gate: G-n)` and the two facts that drive it.
2. **Gates table** — id, requirement (JD words), verdict, evidence quote, where.
3. **Core / Supporting / Nice-to-have table** — same columns, plus weight. Weighted score is shown **only** as
   `met-weight / total-weight` per tier, never a single number that hides a failed gate.
4. **Cross-check failures**.
5. **Probes** — grouped by criterion, each with its follow-up.
6. **Not visible on paper** — items to assess live.
7. **Assumed** — every assumption as `Assumed: X — say otherwise and I change it`.
