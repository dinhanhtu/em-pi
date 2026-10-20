## BE sizing heuristics (pure backend only)

Bands derived from a large enterprise WBS baseline (~2,300 task rows, 21 modules, ~1,000 BE days)
for a regulated line-of-business system. Treat them as starting ranges, not fixed truth.

| Task pattern | Human BE | Notes |
|---|---|---|
| Structural header / non-task text | 0 | No code deliverable |
| Simple flag / config variant | 0.1–0.2 | A conditional rule with no new screen or endpoint |
| Simple read / lookup endpoint | 0.25–0.5 | Single-field lookup, render one or two entity attributes |
| Basic CRUD field group | 0.5–1.0 | Form section with 3–6 fields, validation, save — backend only |
| Standard CRUD module (API only) | 1.0–2.0 | REST endpoints: list, get, create, update, delete |
| Business rule / validation logic | 1.0–2.5 | One eligibility or prerequisite check against existing state |
| Standard CRUD + list + export (backend) | 1.5–3.0 | API + pagination + CSV/PDF generation |
| Complex transactional / stateful flow | 2.0–5.0 | Multi-step with concurrency lock, pre-conditions, rollback |
| External integration (known API) | 3.0–6.0 | REST/SOAP with known spec; request/response mapping. **Add +1.0 human-day +0.55 AI-day overhead per task — see Integration overhead in Bidding calibration.** |
| External integration (unknown protocol) | 5.0–10.0 | Third-party or regulator API; spec unavailable at estimate time |
| Allocation / scheduling algorithm | 5.0–10.0 | Auto-matching with multi-factor constraints, backtracking |
| Security / privacy / MFA module | 3.0–8.0 | Auth flows, data masking, audit trails; AI saves little here |
| Infrastructure / CI-CD / DR setup | 3.0–8.0 | IaC, blue-green deploy, DR config; architecture decisions are human |
| ETL / data migration | 5.0–15.0 | Schema mapping, deduplication, integrity validation |
| Reporting module (backend SQL + export) | 1.5–3.0 | Query + PDF/CSV generation; FE layout is separate |
| AI / ML feature (model integration) | 4.0–10.0 | Scope must be locked before estimating; see Step 8 |

## FE sizing heuristics (pure frontend only)

| Screen / component tier | Human FE | Notes |
|---|---|---|
| Reused component / minor variant | 0.1–0.25 | Drops in an existing component with a config change |
| Simple display / read-only page | 0.25–0.5 | Renders API data; no interaction |
| S — Simple screen | 0.5–1.0 | ≤3 interactive elements; reuses design system; no custom layout |
| M — Standard screen | 1.0–2.0 | Form with 4–8 fields, validation, one interaction flow |
| L — Complex screen | 2.0–4.0 | Multi-section form, modal workflows, dynamic state, search/filter |
| Dashboard / data-viz screen | 2.0–4.0 | Charts, KPI cards, real-time or paginated data table |
| Design system / component library | 3.0–6.0 | Cross-portal shared components, tokens, responsive grid |
| UX wireframes + high-fidelity mockups | 3.0–8.0 | Deliverable is design artefact, not code; billed to Design role |
| WCAG / accessibility audit + remediation | 1.0–3.0 | Per-portal pass; automated scan + manual fix; scales with screen count |
| SEO / performance pass | 0.5–2.0 | Meta, sitemap, Core Web Vitals, CDN config |
| Mobile app screen (iOS + Android) | 4.0–8.0 | Cross-platform framework; separate from web FE |

## Dev self-test overhead (AI-assisted mode only)

When a developer implements with AI assistance they still spend time running the application,
verifying the changed flow visually or via API, and deciding whether to re-prompt or accept.
This is **dev self-test**: human supervision cost that the saving rate does not capture, because
saving rates compress *implementation* effort only.

Add this as a flat overhead on top of `AI FE + AI BE` per task. It does not apply to the
human-only estimate (the human's implementation time already includes their own testing loop).

| Task complexity | Self-test overhead | Applies when |
|---|---|---|
| Config variant / tiny flag (0.1–0.2d tasks) | **0.01 d** (~5 min) | Trivial output; quick smoke-check |
| Standard CRUD / reporting / portal UI | **0.03 d** (~15 min) | Launch app, verify form/list, confirm save |
| Business rule / validation / transactional | **0.05 d** (~25 min) | Multiple paths; edge cases to check manually |
| Complex stateful / integration / security | **0.08 d** (~40 min) | Multi-system flow; harder to observe without running real backends |
| ETL / migration / infra | **0.10 d** (~50 min) | Data inspection, diff verification, environment check |

**Rule:** use the complexity band that matches the task category in Step 2, not the saving-rate
category (they overlap but are distinct). When in doubt, round up one band.

**Project-level formula:**
```
AI Self-Test total = Σ (self_test_overhead_d per task)
AI Total (incl. self-test) = AI FE + AI BE + AI Self-Test total
```

The self-test overhead is **dev time only** — it does not scale through the 2.5× role multiplier
(it is supervision activity, not a separate deliverable role). State this clearly in the report.

**Effective saving rate with self-test included:**
```
Effective AI saving % = 1 − (AI FE + AI BE + AI Self-Test) / (Human FE + Human BE)
```
Report both the raw saving % (implementation only) and the effective saving % (with self-test)
so stakeholders can see the real dev-time reduction.
