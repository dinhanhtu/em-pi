# Product Breakdown column spec

`Layer · Module · Module Name · Sub-module · Sub-module Name · Function ID · Function · Description · Source · API / Jobs (indicative) · Actor · FE · BE · QC · BA · Design · PM · Total (md)`

## Source taxonomy — tag every function row

| Source value | When to use | Row colour |
|---|---|---|
| `Client vX.Y` | Direct from the client's feature list | green |
| `Added – data-object rule` | Added to complete a data object's management surface | amber |
| `Client request (post-vX.Y)` | Explicit client ask received after the baseline list | purple |
| `Added – News (requested)` | News module pattern: sync global feed + regional CRUD | light blue |
| `Added – platform` | Non-negotiable platform work: widget shell, offline support, packaging | orange |

Colour matching is substring-based (`data-object`, `request`, `news`, `platform`, `client`) — minor wording differences still resolve correctly.

## Layer colours

| Layer | Hex | Typical modules |
|---|---|---|
| Foundation | `5B9BD5` (blue) | IAM, Data Migration & Integration, Workflow engine, Config & master data |
| Project Lifecycle | `ED7D31` (orange) | Timesheet Management |
| Employee Portal (EP) | `70AD47` (green) | Profile, Org, Workspace, Leave, Travel, Onboarding, News |
| Financial Visibility | `7030A0` (purple) | Dashboards |

## Function ID format

`MODULExx.n` (e.g. `EP04.5`) or `MODULE-Fnn` (e.g. `EP04-F05`). Keep IDs **stable across versions** — never renumber silently. Scope changes go in the Scope Change tab, not by reassigning IDs.

## API / Jobs column

Auto-generated from verb + named integration keywords in the function name/description:

| Keyword | Integration assumed |
|---|---|
| D365, Dynamics | Microsoft Dynamics 365 |
| Entra, SSO, MFA, RBAC | Microsoft Entra ID |
| M365, SharePoint | Microsoft 365 |
| Kronos | Kronos workforce system |

Override per row with `"api": "POST /api/leave/quick-notify"` in the input JSON.

## Workbook tabs

| Tab | Present when | Content |
|---|---|---|
| Overview | Always | Function counts by source; optional narrative blocks |
| Product Breakdown | Always | Full function-level table; autofilter; frozen header; TOTAL row |
| Module Map | Always | Function counts per sub-module |
| Data Object Coverage | `data_objects` array supplied | Audit of data-object rule: object → missing verbs → added IDs → verdict |
| Scope Change | `scope_change` array supplied | Version-to-version delta: item → previous count → status → current → note |

## Flags to always raise in the summary

| Situation | Flag text |
|---|---|
| Two-way D365 sync (write-back) | "Write-back to D365 is a material architecture change vs read-only pull — confirm system-owner (AXSeva) approval before scoping." |
| Approval-bypass rules | "Approval bypass must still enforce guard rails (e.g. AR-hold on pre-approved hotels) — call out explicitly." |
| Backend-only engine, no admin UI | "Config changes require a deployment. No admin surface means no freeze-window flexibility." |
