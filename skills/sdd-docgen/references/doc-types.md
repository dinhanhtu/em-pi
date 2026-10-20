# Document types

All four were reverse-engineered from the Koufu deliverables (`koufu-v1/docs/output/`). Each type has a template in `templates/` and a registry entry in `templates/doctypes.json`.

| `doc_type` | Deliverable | Default outputs | Template |
|---|---|---|---|
| `sad` | Software Architecture Document: cover, version history, contents, 13 numbered sections, appendix | `.docx` + `.html` | `sad.md` |
| `techstack` | Technology Stack: cover, one table per layer (Technology / Purpose) | `.docx` | `techstack.md` |
| `flow` | Flow Sequence Diagrams for Confirmation: legend, C4 views, one sequence diagram per flow with tick-box review line | `.html` | `flow-sequence.md` |
| `flow-draft` | Draft Sequence Diagram: diagrams only, draft banner, no review boxes | `.html` | `flow-draft.md` |

The `.md` is always the source of truth. Re-run `build` after every edit; never edit the generated `.docx`/`.html`.

## Which source feeds which section

| Source file kind | Feeds |
|---|---|
| Quotation CSV/XLSX (work breakdown, tech task list, assumptions, out of scope) | SAD 1 (summary), 3.2 (technical constraints: the "Tech Task" block), 5.1 (module catalogue: one module per major WBS group), 10 (hosting, environments), 11 (NFR numbers such as concurrent users), 12 (risks from assumptions and out-of-scope); techstack (every technology named) |
| Requirements documents (`.docx`/`.md`) | SAD 2 (business context, stakeholders), 3.1 (confirmed business requirements, with section references); flow (one flow per user journey) |
| Third-party API specs (payment gateway, POS middleware, government API) | SAD 2.4 and 8.1 (integration catalogue), 6.x (key flows), 9.2 (signatures, auth); flow (every step marked with the spec section) |
| Earlier SAD / clarification questions | Q-xxx IDs, version history notes, decisions already taken |

## Section purposes (SAD)

| Section | Must answer |
|---|---|
| 1 Executive Summary | What is replaced, who uses it, runtime shape, the non-negotiable commitments |
| 2 Business and System Context | How the business works, who the stakeholders are, which external systems exist and who owns them |
| 3 Requirements and Constraints | What is confirmed (with source), what is fixed technically, which open decisions change the design |
| 4 Solution Architecture | Style, principles, container view, layering, cross-cutting concerns |
| 5 Functional Decomposition | Module catalogue and why the boundaries sit where they do |
| 6 Key Flows | The flows that carry the platform's weight, each with a sequence diagram |
| 7 Data | Lifecycle, stores, identifiers, money and tax, provenance and audit, personal data, migration |
| 8 Integration | Catalogue, patterns (idempotency, retry, queues), onboarding a new integration |
| 9 Security | Principles, authentication, authorisation, data protection, audit evidence |
| 10 Infrastructure | Hosting, environments, delivery pipeline, backup and disaster recovery |
| 11 Non-Functional Requirements | Targets with the mechanism that meets each |
| 12 Risks | Risk, likelihood, impact, mitigation |
| 13 Appendix | Glossary; anything bulky |

Drop a section only if it truly does not apply, and say so in one line under its heading rather than silently renumbering.
