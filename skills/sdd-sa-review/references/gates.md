# SA Review — Gates & Templates

## §1 — Step 3 NFR Coverage Table

| NFR Category | Check |
|---|---|
| Performance / latency | Plan names the hot path; no unbounded queries |
| Scalability | Plan identifies where load grows; any caching/pagination if needed |
| Security | Auth boundary defined; no secrets in logs; input validated at entry |
| Reliability / availability | Failure modes described; no single point of failure introduced |
| Maintainability | No premature abstraction AND no spaghetti; complexity is documented |
| Data integrity | Transactions/rollback considered for any write path |
| Observability | Key operations emit a log line or metric |

## §2 — Step 7 Report Format

```
🏛️  SA REVIEW: {slug}
   Status: PASS | PASS WITH WARNINGS | BLOCKED
   Arch alignment: ✅/⚠️/❌  (violations: N)
   NFR coverage:   COVERED:N  PARTIAL:N  MISSING:N
   Coupling risks: N
   ADR: ADR-NNN created | none warranted
   Blocking issues: N
   Warnings: N
   Report: specs/{slug}/sa-review.md
▶ Next: /sdd-tasks {slug}  (or fix blocking issues first)
```
