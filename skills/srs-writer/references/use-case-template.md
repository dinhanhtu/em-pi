# Use case anatomy — six blocks in order

Every use case is these six blocks, in this sequence. Reviewers check structure first.

## 1. Heading (H3)

`<Verb> <Object>` — e.g. `Create Flash Report`, `Update Leave Type`.
When numbered: `UC <n>: <Verb> <Object>`. Numbers are sequential across the whole SRS.

Consistent verb set: View … List, View … Details, Create, Update, Delete, Submit, Approve, Reject, Export.

## 2. Info table — 6 rows, fixed order

| Row label | What goes in it |
|---|---|
| `Objective:` | One sentence: "This use case allows [actor] to [verb] [object]." |
| `Actor:` | Role(s) who perform it, e.g. "Asset." / "HR Admin." |
| `Trigger:` | Exact UI action: `User clicks "Create New Report" button on Flash Report List Screen.` |
| `Pre-condition:` | Always include login condition. Add data conditions: `[ID] of User = [Submitter ID] of their Company.` |
| `Post-condition:` | End state on success: `FR is created successfully.` |
| `Jira Ticket linked` *or* `User stories linked` | Tracker item(s). Match the label the project uses. |

## 3. Activity Flows

Label: `Activity Flows`. Numbered basic flow — actor and system steps alternating:

```
(1) User clicks "Create New Report" button on Flash Report List Screen.
(2) System displays Flash Report Creation Screen.
(3) User inputs report data.
(4) User clicks "Save".
(5) System validates input.
    (5.1) Validation fails → system shows error; return to (3).
    (5.2) Validation passes → system creates record; show Details Screen.
```

Use `(n)` for steps, `(n.m)` for branches. These token values are what the BR table's Step column references.

## 4. Screen Description

Label: `Screen Description`.

**List screen** — two-row meta table, then components:

| | |
|---|---|
| Data Source | Which records / query feeds the list |
| Default Sorting | Sort column and direction |

`# | Component | Comp. Type | Description`

**Form / input screen** — components only (no meta table):

`# | Component | Comp. Type | Editable | Mandatory | Description`

Component types: Text box, Dropdown, Button, Label, Date picker, Checkbox, Radio button, Text area.
Reference message codes in Description where a component validates (e.g. "Validates on blur; display IEM1 if empty").
No meaningful screen (e.g. delete confirmation) → write `<N/A>`.

## 5. Business Rules table

Label: `Business Rules`. Three columns: `Step | BR Code | Description`.

| Column | Rules |
|---|---|
| **Step** | The `(n)` or `(n.m)` token(s) from Activity Flows this rule governs. |
| **BR Code** | `BR n`, sequential within the use case. Shared rule → cite `CBR n` instead. |
| **Description** | Opens with a **category label** (see below), then the specifics. Use `[Field]`, `"Value"`, and message codes by code only — never paste message text. |

### BR category labels

| Category | When to use |
|---|---|
| **Displaying Rules** | What screen/data appears; defaults; role-specific visibility. |
| **Validation Rules** / **Validating Rules** | Checks performed; exact error code shown on failure. |
| **Confirmation Rules** | Pre-action confirm dialog; what each button does. |
| **Creation Rules** / **Add-a-Record Rules** | Fields written on create; status set; success message shown. |
| **Updating Rules** | Fields written on update; success message. |
| **Deletion Rules** | Preconditions; what is removed; success message. |
| **Navigation Rules** | Where the user lands after the action. |

## 6. Impact Analysis

Label: `Impact Analysis (If applicable)`.

`No. | Dependency/ Impact on other Function(s) | Module | Impact Description | JIRA Ticket`

List every downstream function this use case affects. If none, keep the labelled empty table — its presence signals the analysis was done.

---

## Worked example — Create Flash Report

**Info table:**
```
Objective:          This use case allows user to create FR.
Actor:              Asset. / Super Admin.
Trigger:            User clicks "Create New Report" button on Flash Report List Screen.
Pre-condition:      User is logged in successfully as actor above.
                    [ID] of User = [Submitter ID] of their Company.
Post-condition:     FR is created successfully.
Jira Ticket linked: FR-101
```

**Business Rules:**

| Step | BR Code | Description |
|---|---|---|
| (2) | BR 16 | **Displaying Rules:** System displays Flash Report Creation Screen. SA can create AFR for any asset; form includes `[Asset]` dropdown to select the target asset. |
| (4)/(5.1) | BR 17 | **Validating Rules:** Display `IEM6` when a Flash Report exists with `[Report Period]` = input `[Report Period]` and `[Company ID]` = `[Company ID]` of current user. |
| (5.2) | BR 18 | **Creation Rules:** Create FR record from input; set `[Status]` = `"Draft"`; set `[User ID]` = `[ID]` of creating user; copy `[Chairman Name]`, `[Chairman Contact]`, `[CEO Name]`, `[CEO Contact]`, `[Company Logo]` from their Company; display Flash Report Details Screen; display `SM5`. |

**Minimal (view-list) use case** — a single BR is enough:

| Step | BR Code | Description |
|---|---|---|
| (2) | BR 1 | **Displaying Rules:** System displays User List Screen. |

Even trivial use cases keep the full six-block structure — consistency is the standard.
