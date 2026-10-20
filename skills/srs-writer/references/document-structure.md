# SRS document structure

Heading levels: H1 = numbered top section, H2 = subsection, H3 = use case or sub-subsection.

## 1. Introduction

| Subsection (H2) | What it contains |
|---|---|
| **Purpose** | Boilerplate: defines scope of business objectives/functions/structure; identifies business processes; establishes basis for acceptance tests. Adapt the first sentence per project. |
| **Overview** | 3–6 sentences: business context, what the system digitizes, core objects and headline functions. |
| **Intended Audience** | Bulleted list: Development team, Documentation team, UAT team — each with a one-line responsibility. |
| **Abbreviations** | `Acronym \| Reference` table. Standard acronyms from `conventions-and-messages.md` + domain ones. Newer standard: format conventions (`[Field]`, `<<Field>>`, `"Text Value"`, `<Value>`) live here as rows, not a separate subsection. |
| **References** | `Title \| Reference \| Description` — BRD, Q&A list, quotation, estimation doc, guidelines. |
| **Scope of Work** | H3 **In Scope** and **Out of Scope** — bulleted lists. (Newer standard.) |

## 2. High Level Requirements

Open with one sentence: "This section provides a high-level view; detail is in Use Case Specifications."

| Subsection (H2) | When to include | Content |
|---|---|---|
| **Workflow Diagram** | Always (newer standard) | Flow diagram per business process + short description. Use placeholder image if diagram not yet drawn. |
| **Object Relationship Diagram** | Always | Figure + `Object \| Key attributes \| Description` table for each object. |
| **State Transition** | When objects have lifecycle states | One H3 + diagram per stateful object. Circle = state, line = action. |
| **Permission Matrix** | When there are multiple actor roles | See layout below. Lead with legend: `O / O* / O** / X`. |

### Permission matrix layout

```
Data Object | Function | Status | <role 1> | … | System Admin | Super Admin | Remarks
Flash Report | Create FR | N/A    | O        | X | X            | O           |
Flash Report | Submit FR | "Draft"| O**      | X | X            | O           |
```

One row per `(object, function, status)` combination. Group actor columns under "General Users" where applicable.

## 3. Common Requirements *(older standard only)*

Include only when the project house style requires it. Subsections (H2):

| Subsection | Content summary |
|---|---|
| Pagination | List navigation; current page n of m |
| Filters | Clear-on-× per field; filter types: text / single-choice / multi-choice / date / month picker; search on button or Enter |
| Sorters | Column-header click; toggles desc → asc → desc |
| Top Navigation Bar | Main page navigation; figure + screen description table |
| Top Right Menu | Change password, logout |
| Front End Validation | Mandatory: IEM on blur, EM on submit; text: stop at max length; image: size/type errors; numeric: integer range |
| Cell of Data Grid | Single line; overflow → "…" |

## 4. Use Case Specifications

Open with: "This section covers functional requirements — input, behavior, and output — for each actor–system interaction."

Group use cases into H2 feature areas, then one H3 per use case following `use-case-template.md`.

| Group | Typical use cases |
|---|---|
| Manage (master data) | View List, Create, Update, Delete — for each configurable entity |
| Workflow | Create, View Details, Submit, Approve, Reject, Update, Delete, Export, Consolidate |
| Access / Account | Login, Logout, Change Password, Forgot Password, Deactivate/Reactivate User |

## 5. Common Business Rules *(when shared rules exist)*

Table: `CBR n \| Name \| Description`. Use cases cite `CBR n` instead of repeating the rule. Examples: password regex, date format, file-size constraints.

## 6. Mockups Screen *(when mockups exist)*

One H2 per screen; H3 "Webpage Version" / "Mobile Version" where both exist. Each: mockup image (placeholder if unavailable) + screen description/element table (label, type, behavior, validation, source). Cover: Login, Create/Update dialogs, List screens, Details screens, confirmation dialogs.

## 7. Appendices

| Subsection (H2) | Content |
|---|---|
| **System Messages** | `<Process>` value table first, then one H3 per message type used: IEM → EM → EB → HM → SM → CM. Every code cited in the body must appear here exactly once. See `conventions-and-messages.md` for column shapes per type. |
| **Email Templates** | One block per `ET n` template. Body text uses `<<Field>>` merge fields. |

### System Messages column shapes

| Type | Table columns |
|---|---|
| IEM | `# \| Module \| Inline Error Code \| Message` |
| EM | `# \| Error Message Code \| Message` |
| EB | `# \| Error Banner Code \| Message` |
| HM | `# \| Module \| Hover Message Code \| Message` |
| SM | `# \| Success Message Code \| Message` |
| CM | `# \| Confirmation Message Code \| Message` |
