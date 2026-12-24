# Test Case Coverage Matrix — 008-steward-router-live

Generated: 2026-12-25

## FR Coverage

| FR ID | Description (short) | Covered by | Status |
|-------|--------------------|-----------:|--------|
| EPI-ROUTE-FR-001 | System MUST expose POST /api/router {text} gated as a model call (wri… | TC-001, TC-004, TC-015, TC-017 | ✅ |
| EPI-ROUTE-FR-002 | On every route request the server MUST build the world snapshot at re… | TC-001, TC-014 | ✅ |
| EPI-ROUTE-FR-003 | The decision MUST be produced by the existing serving path (model/ste… | TC-001, TC-011 | ✅ |
| EPI-ROUTE-FR-004 | The raw answer MUST be validated by parseDecision against the request… | TC-013 | ✅ |
| EPI-ROUTE-FR-005 | The server MUST NOT execute a decision at request time: forward and s… | TC-002, TC-018 | ✅ |
| EPI-ROUTE-FR-006 | Confirming MUST reuse the existing execution paths only — send-to-pan… | TC-002, TC-003, TC-005, TC-014, TC-016 | ✅ |
| EPI-ROUTE-FR-007 | The web client MUST offer Route (and only Route-driven proposals) on… | TC-010 | ✅ |
| EPI-ROUTE-FR-008 | System MUST append one row per route attempt to model/data/live.jsonl… | TC-006, TC-007, TC-008, TC-009 | ✅ |
| EPI-ROUTE-FR-009 | System MUST expose GET /api/router/status returning {up, lastError, p… | TC-010 | ✅ |
| EPI-ROUTE-FR-010 | Route requests MUST be single-flight per dashboard: an in-flight mode… | TC-001, TC-012 | ✅ |
| EPI-ROUTE-FR-011 | With the router off, every existing send-box, pane-picker and TUI flo… | TC-010, TC-019 | ✅ |

## User Story Coverage

| US | Test cases | Status |
|----|-----------|--------|
| US1 A typed message proposes where it goes | TC-001, TC-002, TC-003, TC-004, TC-005 | ✅ |
| US2 Every exchange becomes a training row | TC-006, TC-007, TC-008, TC-009 | ✅ |
| US3 Router off never breaks the box | TC-010, TC-011, TC-012, TC-013 | ✅ |

## Edge Case Coverage

| Edge case | Test case | Status |
|-----------|-----------|--------|
| EC1 `llama-router.service` answers but is busy with a harness replay (sin… | TC-012 | ✅ |
| EC2 Message longer than the prompt budget (a paste): the existing prompt… | TC-014 | ✅ |
| EC3 Router asked from the tunnel (non-loopback): route accepts only with… | TC-015 | ✅ |
| EC4 Two dashboards on one machine: both may route; the collection file is… | TC-006 | ✅ |
| EC5 The catalog (tools/skills shown) changes between proposal and Confirm… | TC-016 | ✅ |
| EC6 Model server up but serving a different model (preset changed): decis… | TC-013 | ✅ |
| EC7 Android app: untouched; it never sees Route (clarification C-3 of 007… | TC-019 | ✅ |
| EC8 Person taps Route with an empty or whitespace box: refused locally be… | TC-017 | ✅ |
| EC9 Clock skew none relevant; rows carry server `ts` only. | TC-006 | ✅ |

## Summary
- FRs covered: 11 / 11
- User stories covered: 3 / 3
- Edge cases covered: 9 / 9
- ❌ Missing coverage: none
