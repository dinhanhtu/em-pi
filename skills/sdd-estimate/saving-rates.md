### AI saving rates (calibrated)

| Category | Saving rate | Rationale |
|---|---|---|
| Security / privacy / MFA / pen-test | **30%** | Legal and regulatory mapping, compliance review — human expertise irreplaceable |
| External integrations (unknown or bespoke protocol) | **33%** | Protocol debugging and third-party handshake; AI can't test against the real system |
| Complex stateful logic (allocation engines, contention windows) | **40%** | Domain rules require a human SME; AI helps implement once the rules are known |
| Business rule / validation prerequisites | **42%** | AI generates the code well once rules are documented |
| Infrastructure / CI-CD / DR / monitoring | **35%** | Architecture decisions are human; boilerplate config helps |
| ETL / data migration scripting | **35%** | Schema mapping and data quality judgements are manual |
| Standard integration (known API/spec) | **45%** | AI generates client code, mapping, error handling well |
| Transactional flows (form-heavy: enrolment, ordering, payment) | **50%** | Form CRUD + validation; AI strong on boilerplate |
| Portal / kiosk / mobile UI sub-steps | **50%** | State transitions and display logic are boilerplate |
| Standard CRUD modules (maintenance forms, list/display) | **55%** | AI generates controllers, DTOs, test stubs efficiently |
| Reporting (SQL + layout + export) | **55%** | Templated SQL and PDF layout compress well |
| Tiny config variants (0.1–0.2d tasks) | **55%** | Virtually all boilerplate |

**Project average**: 45–50% saving across a typical enterprise system (high CRUD and reporting share).
This is a judgement figure. The SDD ledger can neither confirm nor refute it — see Step 0d.

---

