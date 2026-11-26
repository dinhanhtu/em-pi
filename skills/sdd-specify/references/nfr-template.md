## Non-Functional Requirements Template

Every spec MUST include a `## Non-Functional Requirements` section. This is the primary input for the
SA Review gate (`sdd-sa-review`) that runs after `sdd-plan`. Without it, the SA gate cannot verify
arch alignment and will rate every NFR category as MISSING.

For each category, write a short statement scoped to THIS feature. If a category genuinely does not
apply, write `N/A — <one-line reason>`.

```markdown
## Non-Functional Requirements

| Category | Requirement | Priority |
|---|---|---|
| Performance | [e.g. "P95 response time ≤ 200ms for the primary API endpoint under 100 RPS"] | P1/P2/P3 |
| Scalability | [e.g. "Must handle 10× current load without architectural change"] | … |
| Security | [e.g. "All inputs validated at API boundary; no PII in logs"] | … |
| Reliability | [e.g. "Graceful degradation if external service is unavailable"] | … |
| Maintainability | [e.g. "New module ≤ 200 lines; no new cross-cutting dependencies"] | … |
| Data integrity | [e.g. "Write operations wrapped in a transaction; rollback on error"] | … |
| Observability | [e.g. "Emit a structured log line for every state change; expose a /health endpoint"] | … |
```

**P1** = required before launch; **P2** = required before GA; **P3** = nice-to-have / post-launch. If a category doesn't apply, write `N/A — <one-line reason>`. If unknown, write `TBD — SA to define before plan phase`.
