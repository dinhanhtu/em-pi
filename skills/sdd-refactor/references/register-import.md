# Register, Import & Token Commands

## §1 Phase 2b: Register Feature, Import Tasks, Record Planning Tokens

### Register Feature

```bash
bash em register-feature <slug> "<short-name>" --description "<one-line description>" --priority P2 --complexity medium --category refactor
```

### Import Tasks

If the refactor plan includes a task breakdown in `specs/<slug>/tasks.md`, import it:

```bash
bash em import-tasks <slug>
```

### Record Planning Tokens

```bash
bash em record-tokens <slug> --spec <N> --plan <N> --tasks <N> --time <total_elapsed> --implementer claude --model <model>
```

Estimate tokens: ~4 tokens/word for context read + generated text. Audit phase ~5–10k, plan ~10–20k. When unsure, use the midpoint.

## §2 Phase 3 Finish: Execution Tokens & Feature Status

1. **Record execution tokens**:
   ```bash
   bash em record-tokens <slug> --implement <N> --time <execution_elapsed> --implementer claude --model <model>
   ```

2. **Update feature status**:
   ```bash
   bash em update-feature-status <slug> done
   ```
