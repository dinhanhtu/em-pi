# MCP Call Reference — sdd-tasks

## §1 — check_permission_mirror

**After writing tasks.md**, verify the mirror is already complete by calling:

```
check_permission_mirror({})
```

If it returns `MISSING` strings for this feature's new permission group, add the FE INFRA task (step 2) before the tasks.md is committed. `ORPHAN` results are informational — no action required.

## §2 — record_pipeline_tokens

Call via the `project-hub` MCP:

```
record_pipeline_tokens({
  slug: "<slug>",
  tasks_tokens: <tokens_used>,
  tasks_time_secs: <elapsed_seconds>,
  time_mins: 0,
  tokens_estimated: true,
  implementer_type: "claude",
  implementer_model: "<model-id>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Tasks phase typically ~30–75k tokens (single-stack ~30k, full-stack ~75k). When unsure, use the midpoint (~45k).
