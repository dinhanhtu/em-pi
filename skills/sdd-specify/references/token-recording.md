## Record Token Usage

After completing this phase (when running standalone, not via `sdd-feature`), record token usage so the spec phase cost is captured. Skip this step if the spec was authored inside a full `sdd-feature` run — that skill calls `em record-tokens` once with all three phases at the end.

```bash
em record-tokens <slug> --spec <tokens_used> --time <elapsed_minutes> --model "<model-id>"
```

Estimate tokens: ~4 tokens/word for context read + generated text. Spec phase typically ~5–15k tokens. When unsure, use the midpoint (~10k).
