## §1 — Probe bank (Step 3 table)

| JD area | Probe pattern | Strong answer must contain |
|---|---|---|
| SOLID / design | "Here is a handler that parses, queries and formats. What breaks at 10x and how do you split it?" (SOLID-S, CA-3) | one reason to change, thin handler, use case, port at the consumer |
| Clean Architecture | "Where does the DB driver import live, and why can't the domain see it?" (CA-1, SOLID-D) | dependency rule, composition root, how it is tested without a DB |
| Over-abstraction | "When did you refuse an interface/layer an agent proposed?" (proportionality) | named second implementation or test seam, or the deletion |
| Microservices | "Walk the boundary you drew. Who owns the data? What fails when service B is slow?" (distributed_design) | context, data ownership, timeout/retry/idempotency, what they would change |
| Monolith judgement | "When would you not split this?" | a real force list, not fashion |
| Data | "Add a NOT NULL column to a 200M-row table with zero downtime." (data_modeling.safe_migrations) | expand/contract, batched backfill, CONCURRENTLY, rollback |
| REST | "Design retry-safe `POST /payments`." (api_design.idempotency) | Idempotency-Key, replay result, error contract |
| Testing | "A bug was fixed. Show me the test that proves it." (testing.bug_fix_requires_repro) | fails before / passes after, no mock echo, coverage as a floor |
| AI-first | "Tell me about plausible-but-wrong agent code: how you caught it and which fundamental caught it." | a specific defect, the principle/test that caught it, what they changed in their guardrails |
| Ownership | "A metric disagreed with your plan after release. What did you do?" (product_mindset.close_the_loop) | instrumentation, rollback or rewrite of own work |
| Async | "Write the 5-line decision note you'd leave for a colleague who is asleep." | context, options, choice, reason, next step |
