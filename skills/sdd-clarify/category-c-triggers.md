# Category C — Architecture Decision Triggers

Referenced from `.claude/skills/sdd-clarify/SKILL.md` Step 2 (Category C scan).

BA/PM tickets omit architecture by default. Flag a Category C item whenever you see any of these trigger phrases or concepts:

| Trigger phrase / concept | Missing decision |
|---|---|
| "persists", "saves", "remembers", "after refresh" | Storage: new table, existing table, user-prefs store, or client-side? |
| "config", "settings", "preferences", "toggle" | Ownership: per-user / per-project / per-role? Primary key? |
| "export", "download", "generate file" | Format? Sync or async? Server-stored or streamed? |
| "notification", "remind", "alert" | Channel (push/email/in-app)? Trigger? Payload? |
| "real-time", "live update", "sync" | Protocol (WebSocket/SSE/polling)? Who initiates? |
| "search", "filter", "autocomplete" | Server-side or client-side? Which index/query strategy? |
| "permission", "role", "access control" | Permission model? Who grants/revokes? Where enforced? |
| "integration", "external API" | External auth method? Rate-limit handling? Error fallback? |
| "badge", "counter", "status indicator" | Derived live, cached, or stored column? |
| "multi-select", "bulk action" | Selection scope: current page only, or all pages matching filters? |

Other structural choices to flag:
- API design: REST vs event-based? paginated vs streaming?
- Ownership: which service owns this data?
- Sync vs async processing
- Cache strategy
- Error handling contract (status codes, payloads)
