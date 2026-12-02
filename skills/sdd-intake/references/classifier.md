# Classifier Pre-Pass — Full Reference

> `classify` has no CLI equivalent; this is an intentional MCP-only call.

After reading all documents (Step 1), concatenate the requirements text and call the `classify`
MCP tool (truncated to first ~20 000 tokens):

```json
{
  "state": "<requirements text, truncated to ~20k tokens>",
  "questions": {
    "actors":             { "type": "noul", "instructions": "Do the documents clearly identify distinct user actors with named roles and responsibilities?" },
    "features":           { "type": "noul", "instructions": "Are discrete, countable features or user stories enumerated (not just described in prose)?" },
    "acceptance_criteria":{ "type": "noul", "instructions": "Do the documents contain testable acceptance criteria (Given/When/Then or numbered conditions) per feature?" },
    "data_model":         { "type": "noul", "instructions": "Are key entities, relationships, and cardinality described?" },
    "integrations":       { "type": "noul", "instructions": "Are external systems named with integration direction, or is standalone scope explicit?" },
    "scope_boundary":     { "type": "noul", "instructions": "Are both in-scope and out-of-scope boundaries stated?" },
    "tech_constraints":   { "type": "noul", "instructions": "Are stack, deployment target, or NFRs (performance, security, scale) stated?" },
    "overall":            { "type": "score", "instructions": "Overall SDD pipeline readiness of this requirements document.", "range": [1, 5] }
  }
}
```

**Decision logic** (confidence threshold default 0.75; override with `CLASSIFIER_CONFIDENCE_THRESHOLD`):

- **Fast-pass**: every `noul` probability ≥ 0.8 AND `overall` score ≥ 4.0 AND every answer `confidence` ≥ threshold
  → report `✅ INTAKE PASSED (classifier fast-pass)` with per-dimension scores, run `em intake gate --classifier fast-pass …`
  with the dimension verdicts the classifier implies (`present` where `noul` ≥ 0.8). The greenlight file is
  written by the command, so it carries every field the LLM path writes. Skip Step 2 (scoring); still do Step 3 (inventory).

- **Fast-fail**: any of `actors`, `features`, or `acceptance_criteria` (the critical dimensions) has `noul`
  probability < 0.2 AND its `confidence` ≥ threshold
  → report `❌ INTAKE: NOT READY (classifier fast-fail)` naming the failing dimensions. Skip Steps 2–3; run `em intake gate … --questions N` so any stale greenlight is dropped.

- **Otherwise** (borderline scores, any answer `confidence` < threshold, error, `CLASSIFY_NO_BACKEND`,
  `CLASSIFY_MODEL_NOT_FOUND`, `CLASSIFY_UNSUPPORTED_QUESTION`): silently fall through to Step 2 —
  behavior is identical to today.

**Data-privacy note:** when `backend` is `ollama`, all processing is local. If the optional TypeSafe
cloud backend is configured (`TYPESAFE_API_KEY`), the requirements text is sent to `api.typesafe.ai`.
