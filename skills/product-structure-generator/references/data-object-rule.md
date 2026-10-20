# Data-object rule

**Every data object must have functions to manage it.**

A data object is anything the system stores and a user or admin maintains at runtime: employee record, leave balance, leave type, provisional code, timesheet entry, public-holiday master, hotel register, onboarding template, travel form, sync job, quarantine record, user–role assignment, news item, etc.

## Audit — required management surface per object

For every data object a feature touches, verify the client list covers:

| Verb | Required? | Exception |
|---|---|---|
| View / list | Always | — |
| Add / create | Always | Creation-via-migration-only does NOT satisfy steady-state |
| Edit / update | Always | — |
| Remove / deactivate | Always | Prefer soft-delete (deactivate) over hard delete |
| Bulk import | Reference / master data only | Needed at cut-over and for periodic refresh |
| Lifecycle actions | When object has states | Submit, approve, reject, convert, publish, close — whatever the workflow requires |

Missing any verb → **add it**, tag `Added – data-object rule`, record in `data_objects` array for the Data Object Coverage tab.

## Exemptions — mark "OK as-is" with reason

Object is read-only by design because its system of record is external:

| Example | Reason |
|---|---|
| D365 project / phase / milestone | Generated upstream; this product only reads |
| JCR data | Produced by payroll system; view-only here |

State the reason in the `verdict` field: `"OK as-is — sourced from D365, read-only by design"`.

## Common gaps in client feature lists

| Gap pattern | What to add |
|---|---|
| "Submit X" with no edit / withdraw / reject | Edit X, Withdraw X, Reject X |
| "Create X" with no list / edit / delete | View X List, Edit X, Delete/Deactivate X |
| Calculator consuming a rate table (per-diem, JCR, leave policy, holiday master) | View/Add/Edit/Remove on the rate table itself |
| "Configurable" threshold with no admin UI | Admin screen to change the config value |
| Sync/migration with no operations surface | Monitor sync jobs, Retry failed jobs, Review quarantine |
