# Architecture Trigger Scan — Reference Table

BA/PM tickets describe *what* the feature does, not *how* it is built. Before calling `sdd-clarify`,
scan the ticket for the patterns below — each one means an architecture decision is **guaranteed to
be missing** and must become a Category C or D item. Do not infer a default; ask explicitly.

| Trigger phrase / concept | Missing decision to raise |
|---|---|
| "persists", "saves", "remembers", "after refresh/reload" | Where is the data stored? New table, existing table (which?), user-preferences store, or client-side (localStorage / cookie)? |
| "config", "settings", "preferences", "toggle on/off" | Per-user? Per-project? Per-role? Who owns the record? What is the primary key? |
| "export", "download", "generate file" | Format (CSV/PDF/XLSX)? Sync or async? Stored on server or streamed directly? |
| "notification", "remind", "alert" | Channel (push, email, in-app)? Who triggers? What data payload? |
| "real-time", "live update", "sync" | Protocol (WebSocket, SSE, polling)? Who initiates the update? |
| "search", "filter", "autocomplete" | Server-side or client-side? Which index or query strategy? |
| "permission", "role", "access control" | Which permission model? Who grants/revokes? Where is it enforced? |
| "integration", "external API", "third-party" | Auth method for the external service? Rate-limit handling? Error fallback? |
| "badge", "counter", "status indicator" | Source of the count — derived live, cached, or stored column? |
| "multi-select", "bulk action" | Scope of selection — current page only, or all pages matching filters? |
| "item N of M", "numbered sub-item", "step N", "part N" | Dependency on prior items already implemented? Invariants shared with other items (same formula, same guard, same data shape)? Which items are already done — check their code before writing new code. Cross-layer sub-items (BE + FE both touched) → escalate to M/L regardless of line count. |

## Worked Example

Ticket says "The saved configuration persists after the user refreshes the page":

```
[C-1] Storage mechanism for project config not specified
      Options:
        (a) New table `user_dashboard_config` (user_id, project_ids JSON, updated_at) — recommended;
            clean ownership, easy to query, survives cache flush
        (b) Existing user-preferences table — if one exists in the system
        (c) localStorage — no server round-trip, but lost on device change / incognito
      → Which approach?
```
