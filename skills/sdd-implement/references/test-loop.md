# Step 4 — Test Loop (max 3 attempts)

## Procedure

1. **If Step 1.5 ran**, re-run that specific test first — confirm it is now GREEN. This is not optional and not the same as "some test suite passed"; it is the one test written from the independent oracle for this exact task.

2. **Run the impact-scoped test suite:**
   ```bash
   $TI run   # uncommitted changes vs HEAD
   ```
   - `$TI` = `python3 $SKILL_DIR/scripts/impact.py` (`.claude/skills/test-impact` or `~/.claude/skills/test-impact`)
   - Report scope verbatim: `coverage: N of M known test targets`; never write "all tests pass"
   - On the **last task of a feature**: `$TI run --base <main branch>` to cover everything on the branch
   - If no dedicated test exists and Step 1.5 didn't run: run a quick smoke check (import the module, call main function)

3. **If tests PASS** → proceed to Step 5 (security review)

4. **If tests FAIL (attempt N of 3):**
   - Analyze the error output
   - Fix the code based on the error
   - Re-run lint, then re-run the test

5. **If still failing after attempt 2** — check for host-specific issues:
   - Indicators: missing binary, permission denied, port in use, `/nix/store` path, display/GPU errors
   - If host-specific: try in a container:
     ```bash
     podman run --rm -v .:/app -w /app rust:latest sh -c "cargo test {test}"
     ```
   - If no podman/docker or container also fails: treat as a real bug

6. **After 3 failed attempts — DEFER the task:**
   - Revert changes: `git checkout -- {changed-files}`
   - `bash em update-task <task-id> --status todo --notes "<error message, N attempts made, host-specific: yes/no>"`
   - Log the deferral, then **move to the next task** — do not block the pipeline
