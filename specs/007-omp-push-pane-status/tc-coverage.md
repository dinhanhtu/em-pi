# Test Case Coverage Matrix — 007-omp-push-pane-status

Generated: 2026-12-25

## FR Coverage

| FR ID | Description (short) | Covered by | Status |
|-------|--------------------|-----------:|--------|
| EPI-PUSH-FR-001 | System MUST accept POST /api/pane-status carrying {paneId?, session?,… | TC-001, TC-005, TC-006 | ✅ |
| EPI-PUSH-FR-002 | System MUST publish an accepted pushed status immediately (clarificat… | TC-001, TC-010, TC-014, TC-020 | ✅ |
| EPI-PUSH-FR-003 | Event stream frames MUST remain plain single-data: JSON with a kind f… | TC-012, TC-013 | ✅ |
| EPI-PUSH-FR-004 | System MUST publish kind: "panes" with a monotonically changed revisi… | TC-011, TC-019 | ✅ |
| EPI-PUSH-FR-005 | Every pane em-pi itself starts (tmux, pty, and rex backends) MUST rec… | TC-003, TC-020 | ✅ |
| EPI-PUSH-FR-006 | The omp side producer MUST be the existing em-pi omp extension (agent… | TC-003, TC-020 | ✅ |
| EPI-PUSH-FR-007 | The idle watcher MUST keep ask, approval and session-file checks on e… | TC-008, TC-009 | ✅ |
| EPI-PUSH-FR-008 | The web client MUST refetch a polled view immediately on a matching p… | TC-002, TC-004 | ✅ |
| EPI-PUSH-FR-009 | Pushed payloads and published events MUST carry only pane ids and sho… | TC-007 | ✅ |
| EPI-PUSH-FR-010 | System MUST prune pane-status hints that no listed pane matches and t… | TC-015 | ✅ |
| EPI-PUSH-FR-011 | When no client is subscribed to the event stream, the watcher MUST be… | TC-016, TC-017 | ✅ |

## User Story Coverage

| US | Test cases | Status |
|----|-----------|--------|
| US1 Status changes reach the phone within a second | TC-001, TC-002, TC-003, TC-004, TC-020 | ✅ |
| US2 The server stops scraping fresh panes | TC-008, TC-009, TC-010 | ✅ |
| US3 List changes are announced, not discovered | TC-011, TC-012, TC-020 | ✅ |

## Edge Case Coverage

| Edge case | Test case | Status |
|-----------|-----------|--------|
| EC1 SSE streams through the tunnel close on their own sometimes (observed… | TC-004 | ✅ |
| EC2 Out-of-order or duplicate pushes (a late `idle` after a newer `busy`)… | TC-014 | ✅ |
| EC3 A push names a pane id that does not exist (stale env, dead pane): it… | TC-015 | ✅ |
| EC4 No token configured (write routes disabled): pushes are refused, and… | TC-005 | ✅ |
| EC5 A slow client whose SSE backpressure would stall a write: publishing… | TC-016 | ✅ |
| EC6 A shell (non-agent) pane: no status producer exists (E-1 resolved: ou… | TC-019 | ✅ |
| EC7 Hook payload with oversized or malformed fields: clamped or rejected… | TC-007 | ✅ |
| EC8 Two dashboards (ports 4790/4799) on one machine: hooks post to the co… | TC-018 | ✅ |

## Summary
- FRs covered: 11 / 11
- User stories covered: 3 / 3
- Edge cases covered: 8 / 8
- ❌ Missing coverage: none
