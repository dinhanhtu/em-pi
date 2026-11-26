## Record Token Usage

After completing this phase (when running standalone, not via `sdd-feature`), record token usage so the spec phase cost is captured. Skip this step if the spec was authored inside a full `sdd-feature` run — that skill calls `record_pipeline_tokens` once with all three phases at the end.

Use the CLI (preferred — lower token cost):

```bash
em record-tokens <slug> --spec <tokens_used> --time <elapsed_minutes> --model "<model-id>"
```

Fallback MCP (if CLI unavailable):

```
record_pipeline_tokens({ slug: "<slug>", spec_tokens: <tokens_used>, spec_time_secs: <elapsed_seconds>, time_mins: 0, tokens_estimated: true, implementer_type: "claude", implementer_model: "<model-id>" })
```

Estimate tokens: ~4 tokens/word for context read + generated text. Spec phase typically ~5–15k tokens. When unsure, use the midpoint (~10k).
