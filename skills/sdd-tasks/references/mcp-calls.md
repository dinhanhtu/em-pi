# MCP Call Reference — sdd-tasks

## §1 — check_permission_mirror

**After writing tasks.md**, verify the mirror is already complete by calling:

```
check_permission_mirror({})
```

If it returns `MISSING` strings for this feature's new permission group, add the FE INFRA task (step 2) before the tasks.md is committed. `ORPHAN` results are informational — no action required.

## §2 — Record tasks tokens

```bash
em record-tokens <slug> --tasks <tokens_used> --time <elapsed_minutes> --model "<model-id>"
```

Estimate tokens: ~4 tokens/word for context read + generated text. Tasks phase typically ~30–75k tokens (single-stack ~30k, full-stack ~75k). When unsure, use the midpoint (~45k).
