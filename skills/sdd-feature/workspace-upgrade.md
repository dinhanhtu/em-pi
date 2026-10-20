### Step -1 — WORKSPACE UPGRADE GATE

Before anything else, verify the project workspace is current:

```bash
test -f .em-sdd/rules.json && echo "OK" || echo "MISSING"
```

**If `OK`** → continue to Step 0.

**If `MISSING`** — the project has an older `.em-sdd/` without `rules.json`. Generate it now:

1. Read available workspace docs to extract project-specific constraints:
   ```bash
   cat specs/constitution.md 2>/dev/null
   cat .em-sdd/code-quality.md 2>/dev/null
   ```

2. Run `em init` to write the default `rules.json` (write-if-missing, safe to run):
   ```bash
   em init
   ```

3. Verify it was created:
   ```bash
   test -f .em-sdd/rules.json && echo "created" || echo "FAILED"
   ```

4. If the project has a `specs/constitution.md` with tech-stack or security constraints not in the default template, append a `"project"` key to `.em-sdd/rules.json` capturing those project-specific rules (e.g. auth provider, ORM rules, commit conventions). This is the only standard-key edit.

5. Populate `bug_patterns` from git history. Run:
   ```bash
   git log --format="%s" --all | grep -iE "^fix" | sort | uniq -c | sort -rn | head -60
   ```
   Cluster the output by theme (null safety, API contract drift, schema mapping, ID confusion, CSS regression, merge conflicts, auth, migration reliability, etc.). For each cluster with 3+ occurrences, write one entry into the `bug_patterns.patterns` array of `.em-sdd/rules.json` using this shape:
   ```json
   {
     "id": "<LAYER>-<CATEGORY>-<NN>",
     "category": "<short label>",
     "symptoms": ["<commit message pattern>", "..."],
     "root_cause": "<one sentence WHY>",
     "check": "<what to verify before writing the fix>",
     "prevention": "<what to do differently next time>"
   }
   ```
   Layer prefix: `BE` for backend, `FE` for frontend, `INFRA` for docker/CI/env, `SHARED` for cross-cutting.
   Only write patterns with 3+ real occurrences — do not fabricate patterns from sparse data.

6. Report:
   ```
   ⚡ Workspace upgraded: .em-sdd/rules.json written
      Source: em init (default template + project constraints + git history analysis)
      Bug patterns extracted: <N> (from <total> fix commits)
   ```

Then continue to Step 0.
