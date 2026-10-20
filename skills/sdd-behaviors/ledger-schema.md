# Ledger Entry Schema

Each line in `ledger.jsonl` is one operation:

```json
{
  "op": "add|update|deprecate|merge",
  "id": "{DOMAIN}-{NNN}",
  "ts": "YYYY-MM-DD",
  "feature_id": "005",
  "feature_slug": "dashboard-timesheet-tab",
  "domain": "ui|api|business-logic|auth|data|integration",
  "rule": "One-sentence description of expected behavior",
  "given": "Pre-condition or system state",
  "when": "Trigger action or event",
  "then": "Expected outcome from user/system perspective",
  "source": "docs/path.md#section or SRS-v1.4 or TICKET-ID",
  "owner": "BA|PO|UX|Dev",
  "priority": "P1|P2|P3",
  "tags": ["keyword1", "keyword2"],
  "status": "active|deprecated|superseded",
  "notes": "Context, traceability IDs, reason for change"
}
```

## ID Format

`{DOMAIN_PREFIX}-{NNN}` — domain prefix + zero-padded 3-digit sequence:

| Domain | Prefix | Example |
|---|---|---|
| ui | UI | UI-042 |
| api | API | API-015 |
| auth | AUTH | AUTH-007 |
| business-logic | BL | BL-031 |
| data | DATA | DATA-019 |
| integration | INT | INT-004 |

IDs are **permanent** — never reassigned, even when content changes or behavior is deprecated.

## Op Types

| Op | Meaning |
|---|---|
| `add` | New behavior. All fields required. |
| `update` | Revised behavior (content changed, e.g. SRS updated). Carry forward all fields; changed fields reflect new values. Include `reason` field explaining the change. |
| `deprecate` | Behavior no longer applies. Include `reason`. |
| `merge` | Two behaviors consolidated. Include `superseded_by` (surviving ID) or `supersedes` (IDs merged in). |

## View Materialization Rules (replay order = insertion order)

1. Start with empty map keyed by `id`
2. `add` → insert record
3. `update` → merge fields over existing record (only changed fields need to be in the ledger entry)
4. `deprecate` → set `status: "deprecated"` on existing record
5. `merge` → set `status: "superseded"`, `superseded_by: "{id}"` on old record; update surviving record
6. Write each domain's active records (status = `active`) to `views/{domain}.jsonl`
7. Write all active records to `views/current.jsonl`

## Domain Categories

- **ui**: User-facing interactions, visual states, error messages, form validation, navigation, responsive behavior, loading/empty states, accessibility
- **auth**: Login/logout flows, session management, role-based access, token handling, password rules, MFA, OAuth flows
- **business-logic**: Calculations, transformations, conditional workflows, state machines, scheduling, pricing rules, discounts
- **api**: Request/response contracts, HTTP status codes, error payloads, rate limits, pagination, versioning
- **data**: Validation rules, format constraints, defaults, cascading updates, uniqueness, referential integrity
- **integration**: Third-party API interactions, webhook handling, event publishing, retry behavior, circuit breakers
