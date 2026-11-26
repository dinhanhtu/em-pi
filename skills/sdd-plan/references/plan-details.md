## §1 — Phase 0: Research

Before writing the plan, research better solutions:

1. **Search web for alternatives**: Use `WebFetch` or web search to look up:
   - Existing libraries/packages that solve this problem (avoid reinventing)
   - Architectural patterns used by similar projects
   - Best practices and common pitfalls for this type of feature
   - Performance benchmarks if relevant

2. **Check library docs**: If a library is being considered, fetch its current docs to verify:
   - API compatibility with our Node.js/ESM stack
   - Bundle size / dependency footprint
   - Maintenance status (last commit, open issues)
   - Use `context7` MCP if available for library documentation

3. **Compare approaches**: Document at least 2 viable approaches with trade-offs:
   - Option A: [simplest/most standard]
   - Option B: [most capable/scalable]
   - Recommendation with reasoning

4. **Save research**: Write findings to `specs/{feature-slug}/research.md` including:
   - Links to references consulted
   - Libraries evaluated (with versions)
   - Approach comparison table
   - Chosen approach and why

## §2 — record_pipeline_tokens

Call via the `project-hub` MCP:

```
record_pipeline_tokens({
  slug: "<slug>",
  plan_tokens: <tokens_used>,
  plan_time_secs: <elapsed_seconds>,
  time_mins: 0,
  tokens_estimated: true,
  implementer_type: "claude",
  implementer_model: "<model-id>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Plan phase typically ~25–80k tokens. When unsure, use the midpoint (~50k).
