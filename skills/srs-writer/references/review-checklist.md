# SRS review checklist

Classify every finding: **Must-fix** (standard violated) / **Should-fix** (inconsistent) / **Nice-to-have** (clarity).
For each finding: location (section / use case / table), offending text, corrected form.

## Document completeness

| Check | Must-fix if… |
|---|---|
| Built with correct header/footer | Header missing product name or shows placeholder; footer missing "Prepared By" |
| TOC present | Absent |
| Core sections present | Missing any of: Introduction, High Level Requirements, Use Case Specifications, Appendices |
| Introduction subsections | Missing Purpose, Overview, Intended Audience, Abbreviations, References, or Scope of Work |
| Abbreviations table | Missing any message prefix (IEM/EM/EB/HM/SM/CM) actually used in the body, or missing format conventions rows |

## Notation (highest-frequency failures)

| Check | Must-fix if… |
|---|---|
| Fields bracketed `[Field]` | Any bare field reference without brackets |
| Status/button values quoted `"Value"` | Any literal value without double quotes |
| Special values use `<Value>` | Mixed notation |
| Email merge fields use `<<Field>>` | Wrong bracket count |
| Message codes — prefix matches behavior | `EM` used for field-level error (should be `IEM`); `EM` used for success (should be `SM`); `SM` or `CM` used for a failure |
| Message codes — body cites code only | Any rule pastes message text next to its code: `SM4: "…"` |
| Code format | Space in code (`IEM 1`); wrong variant separator (`IEM1.1` instead of `IEM1_1`) |
| System Messages appendix | Missing `<Process>` value table; IEM/HM tables missing Module column; any code cited in body not defined here; any code defined here but never cited |

## Use cases — check every one

| Check | Must-fix if… |
|---|---|
| Heading format | Not `<Verb> <Object>` or `UC <n>: <Verb> <Object>`; numbers not sequential |
| Info table — 6 rows | Missing any of: Objective, Actor, Trigger, Pre-condition, Post-condition, tracker-link row |
| Pre-condition includes login | Login condition absent |
| Activity Flows present | Section missing; steps not using `(n)` / `(n.m)` tokens |
| Screen Description present | Section missing; list screens missing Data Source / Default Sorting meta table; form screens missing Editable/Mandatory columns; not `<N/A>` when truly screenless |
| Business Rules table | Columns not `Step \| BR Code \| Description`; BR codes not sequential; any Step value not a real activity-flow token |
| Each BR opens with category label | No category label; wrong category for the rule type |
| Validation BRs name the error code | Validation rule describes a check but cites no message code |
| Impact Analysis table present | Section absent (even empty table is required) |
| CBR citation instead of restatement | Shared rule repeated verbatim instead of citing `CBR n` |

## High-level artifacts

| Check | Must-fix if… |
|---|---|
| Object Relationship Diagram + Object Description table | Either absent |
| Workflow Diagram | Absent (newer standard) |
| State Transition | Stateful objects exist but no diagram |
| Permission Matrix | Multiple roles exist but no matrix; cells use values other than `O` / `O*` / `O**` / `X`; matrix missing a (object, function, status) combination |

## Coverage cross-checks

| Check | Flag if… |
|---|---|
| Every ORD object has CRUD use cases | Object in diagram but no corresponding View/Create/Update/Delete use cases |
| Every state reachable | State in diagram with no use case that transitions into it |
| Every screen referenced has a Mockups section | Trigger or BR names a screen that has no Mockups H2 |
| Actor consistency | Actor in Permission Matrix with no use case; use case actor not in Permission Matrix |

## Review output format

```
[Must-fix / Should-fix / Nice-to-have]
Location: <section name> → <use case title> → <table/block>
Problem:  <one sentence>
Found:    "<quoted offending text>"
Fix:      "<corrected form>"
```

Close with: one-line verdict (meets / does not meet standard) + top 3 fixes by priority.
Offer a corrected `.docx` if the user wants more than a report.
