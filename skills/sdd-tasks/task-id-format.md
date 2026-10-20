# Task ID Format and Tag Reference

## ID Scheme

`{PROJ}-{FEAT}-{LAYER}-{NNN}` where:
- **PROJ**: from `specs/constitution.md` (e.g. `CKK`)
- **FEAT**: short feature code from the spec front matter (e.g. `AUTH`)
- **LAYER**: one of `BE` / `FE` / `AND` / `IOS` / `INFRA` / `DATA` / `QA` / `DOC`; the NNN counter resets per (FEAT, LAYER) pair

Example task line: `- [ ] CKK-AUTH-BE-001 [P?] [US#?] Description in file/path.js`

**Sub-tasks**: tasks too big for one sitting split into children by appending `.N` to the parent id
(`CKK-AUTH-BE-008.1`), listed indented under the parent; the dashboard nests them and rolls status up.

## Tags

| Tag | Meaning |
|-----|---------|
| `[P]` | Can run in parallel — different files, no dependencies on sibling tasks |
| `[US1]`, `[US2]` … | Links task to user story N from the spec |
| `[CT:<id>]` | Interface contract the task implements (e.g. `[CT:CKK-AUTH-CT-001]`) |
| `[TC:<id>]` | Test case in `testcases.json` this task must make pass (e.g. `[TC:TC-007]`) |
| `[BH:<id>]` | Behavior ledger entry satisfied (e.g. `[BH:UI-042]`); use when no testcases.json exists yet |
| `[sweep]` | Homogeneous mechanical transform across ≥3 call sites — emit ONE task, not N |

Every task under a User Story phase carries at least one `[TC:...]` or `[BH:...]` tag.
This is what lets `/sdd-implement` write the failing test before the code.

## Reuse Table Template

Copy this block into `tasks.md` verbatim, filling in the rows:

    ## Reuse Table

    | Element | Decision | Target (inventory id) | Justification (required for NEW) |
    |---------|----------|------------------------|-----------------------------------|
    | validate() | REUSE | validate_phase_artifact@rust-core/src/validate/mod.rs | — |
    | MyNewHelper | NEW | — | no existing helper normalises this input format |

If nothing is reusable: `Reuse Table: none (no reusable elements)`
