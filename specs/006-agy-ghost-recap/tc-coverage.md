# Test Case Coverage Matrix — 006-agy-ghost-recap

Generated: 2026-12-23

## FR Coverage

| FR ID | Description (short) | Covered by | Status |
|-------|--------------------|-----------:|--------|
| EPI-AGGR-FR-001 | System MUST generate agy ghost text and recap using a local Ollama /… | TC-001 | ✅ |
| EPI-AGGR-FR-002 | System MUST trigger generation automatically when an agy pane is idle… | TC-001, TC-003 | ✅ |
| EPI-AGGR-FR-003 | System MUST provide an opt-out toggle via environment variable EM_PI_… | TC-004 | ✅ |
| EPI-AGGR-FR-004 | System MUST read only a bounded tail of the agy transcript using exis… | TC-001, TC-006, TC-009, TC-011 | ✅ |
| EPI-AGGR-FR-005 | System MUST cache { recap, ghost, transcriptKey, createdAt } per pane… | TC-002 | ✅ |
| EPI-AGGR-FR-006 | System MUST expose generated agy ghost text through the existing GET… | TC-001, TC-010, TC-011 | ✅ |
| EPI-AGGR-FR-007 | System MUST discard an in-flight generation result if the pane became… | TC-008 | ✅ |
| EPI-AGGR-FR-008 | System MUST fail open (return null values, never HTTP 5xx or blocked… | TC-006, TC-007 | ✅ |
| EPI-AGGR-FR-009 | System MUST pass generated agy ghost suggestions through the existing… | TC-005 | ✅ |
| EPI-AGGR-FR-010 | System MUST surface generated agy recap in the UI — [NEEDS CLARIFICAT… | TC-001 | ✅ |

## User Story Coverage

| US | Test cases | Status |
|----|-----------|--------|
| US1 Suggested next message (ghost text) for idle agy… | TC-001, TC-002, TC-003, TC-004 | ✅ |
| US2 Session recap for idle agy panes | TC-001 | ✅ |
| US3 Autopilot and safety compatibility | TC-005 | ✅ |

## Edge Case Coverage

| Edge case | Test case | Status |
|-----------|-----------|--------|
| EC1 What happens when an `agy` pane has no linked transcript file yet (br… | TC-006 | ✅ |
| EC2 What happens when local Ollama/llama.cpp returns malformed JSON, non-… | TC-007 | ✅ |
| EC3 What happens when a pane receives new input or becomes busy while an… | TC-008 | ✅ |
| EC4 What happens when a transcript file is very large (multi-MB)? Read on… | TC-009 | ✅ |
| EC5 What happens when the caller has no valid auth token? `GET /api/panes… | TC-010 | ✅ |
| EC6 What happens when `agy` runs in a rex `rx:` pane or nested nvim termi… | TC-011 | ✅ |

## Summary
- FRs covered: 10 / 10
- User stories covered: 3 / 3
- Edge cases covered: 6 / 6
- ❌ Missing coverage: none
