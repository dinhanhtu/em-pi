# Notation rules — apply in every mode

## Field and value notation

| Notation | Meaning | Example |
|----------|---------|---------|
| `[Field]` | Stored attribute of a data object | `[Status]`, `[Report Period]`, `[Company ID]` |
| `"Text Value"` | Literal — button label, status value, screen name | `"Draft"`, `"Create New Report"` |
| `<Value>` | Computed / special value, not a literal | `<Today>`, `<Current User>` |
| `<<Field>>` | Merge field inside Email Templates only | `Dear <<User Name>>,` |

**Rules:**
- Bracket every stored attribute: `[Status] of FR = "Draft"`, never "the status is Draft".
- Field assignments in rules: `Update [Status] of FR = "Submitted".`
- Status values, button names, screen titles → double quotes always.
- Introduce abbreviations once (FR, CFR, etc.) then use them throughout.

## Standard abbreviations — include in every SRS

| Acronym | Reference |
|---------|-----------|
| UC | Use Case |
| BR | Business Rules |
| CBR | Common Business Rules |
| IEM | Inline Error Message |
| EM | Error Message |
| EB | Error Banner |
| HM | Hover Message |
| SM | Success Message |
| CM | Confirmation Message |
| ET | Email Template |
| N/A | Not Applicable or Not Available |
| TBU | To Be Updated |
| UAT | User Acceptance Testing |

Add domain acronyms (object names, role names) per project. Every message prefix used in the document body must appear in this table.

## Choose the right message prefix

The prefix is a semantic decision — it tells the developer *where and how* the message renders. Using the wrong one is a defect.

| Situation | Prefix | Example wording |
|-----------|--------|-----------------|
| Field-level validation (on blur / on submit) | `IEM` | "This field is required." |
| Whole operation failed (toast or dialog) | `EM` | "Error. Cannot delete — Active child records exist." |
| Page/section-level banner after bulk failure | `EB` | "Upload failed. File exceeds maximum size." |
| Hover / tooltip on upload or attachment | `HM` | "File type not supported." |
| Action completed successfully | `SM` | "Employee created successfully." |
| Pre-action confirm dialog (title + body + buttons) | `CM` | "Delete user? / Are you sure? / Cancel / Delete" |

**Code format:** `PREFIX+number`, no space — `IEM1`, `SM4`, `HM2`. Process-variant suffix: `IEM1_1` (underscore + `<Process>` row index).

**In business rules: cite code only, never text.** Write `display SM4`, not `display SM4: "Employee updated successfully."` The wording lives only in the System Messages appendix.

## `<Process>` value table — define once in Appendices

| # | Action | `<Process>` value |
|---|--------|-------------------|
| 1 | Create | Create |
| 2 | Edit | Edit |
| 3 | Delete | Delete |
| 4 | Verify | Verify |
| 5 | Approve | Approve |
| 6 | Bulk verify | Bulk verify |
| 7 | Bulk approve | Bulk approve |
| 8 | Take action | Take action |

Use `_n` variants only when wording actually differs per action:
```
IEM1    : "This field is required."
IEM1_1  : "Error. Cannot Create — This field is required."
IEM1_2  : "Error. Cannot Edit — This field is required."
```

## Standard validation wording — reuse exactly

| Message type | Wording pattern |
|---|---|
| Required field | `"This field is required."` |
| Wrong format | `"Error. Wrong [field name] format."` |
| Character limit | `"Error. Cannot <Process> — Character limit exceeded (<max length>)."` |
| Duplicate value | `"Error. Cannot <Process> — [field] already exists."` |
| Delete blocked | `"Error. Cannot delete — Active child records exist."` |
| Success | `"<Entity> <past-tense verb> successfully."` |
| Confirm (irreversible) | title / "Are you sure you want to <action>? This action is not reversible." / Cancel / <Action> |

## Permission matrix cell values

| Cell | Meaning |
|------|---------|
| `O` | Actor has permission |
| `O*` | Permission on own-created items only |
| `O**` | Permission on items assigned to them only |
| `X` | No permission |
