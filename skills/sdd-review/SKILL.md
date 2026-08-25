---
name: sdd-review
description: Run security and quality review on changed files
tags: [sdd, review, security, quality]
---

Run a standalone security and quality review on task changes.

## Instructions

1. Use `mcp_run` to read shared rules:
   - `cat specs/constitution.md`
   - `cat .em-sdd/rules.json` — apply `code_quality` and `confirm_before` sections for this review
2. Identify which files to review from the arguments or recent git changes
3. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-review", feature_slug: "{slug}", check_compaction: true })`
   - Apply prior learnings as context for this run

## What to review

$ARGUMENTS

If a task ID (e.g., `my-feature-T003`): review the files associated with that task.
If file paths: review those specific files.
If empty: review uncommitted changes (`git diff --name-only` + `git diff --cached --name-only`).

## Review Process

1. Read each target file using `mcp_run` or `search_project`
2. Check for OWASP Top 10 vulnerabilities:
   - Hardcoded secrets/keys
   - Injection vulnerabilities (SQL, Command, XSS)
   - Broken access control
   - Improper error handling (exposing stack traces)
   - Path traversal
   - SSRF
3. Check quality:
   - Constitution compliance
   - Code follows existing patterns
   - No scope creep or premature abstractions
   - Proper error handling at boundaries

## Output Format

Start your response with exactly one of:
- `[PASS]` — Code is safe and high quality
- `[FAIL]` — Security risks or critical quality issues found

Followed by a concise summary of findings.

Then, in this order — recall first, filtering second:

1. **SWEEP** — a table of every finding: `id | category | file:line | claim | evidence | confidence`.
   Include `confidence: low` rows. No severity words, no dropping, no prioritising yet.
2. **TRIAGE** — every `F-NN` from the sweep exactly once, with `must-fix` / `should-fix` / `nit` /
   `dismissed — <evidence>`. `count(sweep) == count(triage)`, or the review is invalid.

`[FAIL]` iff triage contains at least one `must-fix`. Style and nit findings never drive the verdict,
but they are still reported.

If `[FAIL]`, list specific files, lines, and reasons. Then add:

```
SUGGESTED CHANGE:
<the smallest concrete fix a developer could apply by hand>
```

## Duplicate-vs-inventory check (US3)

If `.em-sdd/inventory/inventory.json` exists, compare newly-added or modified functions and
components in the changeset against the inventory:

1. For each new symbol in the diff (functions, components, hooks), normalise the name (strip
   trailing `()`, lowercase) and check if an entry with a similar name exists in inventory.json.
2. If a close match is found (same or very similar normalised name, same language), report it as a
   duplicate finding:
   ```
   DUPLICATE: `newFn` (src/lib/new.rs:42) closely matches inventory entry
               `newFn@src/lib/existing.rs:17` — consider REUSE or EXTEND
   ```
3. If no inventory exists yet, skip this step and note "inventory not generated — run `em inventory`".
4. **Zero false-positives rule**: only flag when the normalised names match closely AND the language
   matches. Do not flag when the changeset explicitly extends (adds parameters/variants to) the
   existing entry, or when the existing entry is in a clearly different domain (e.g. a test helper).

This check is advisory — findings are reported but do not by themselves change `[PASS]`/`[FAIL]`
unless the finding is also a clear reuse violation (the new code reimplements identical logic).

## Rules

- Report everything you find, then filter in the triage pass. Never pre-filter while reading:
  suppressing "nitpicks" during the sweep measurably reduces real findings too
- Dismissing a finding requires evidence — the test that covers it, the line that already handles it,
  or the convention it follows. Silent drops are not allowed
- One `SUGGESTED CHANGE:` per `must-fix` item, not one per review
- If uncertain about severity, default to flagging it with a note
- This review does NOT auto-fix — it reports findings for the developer

## Capture Learning

After completion, call `record_learning`:

```
record_learning({
  skill: "sdd-review",
  feature_slug: "{slug}",
  outcome: "success",
  signal_type: "positive",
  content: "Brief description of what was learned",
  context: "relevant details if friction occurred",
  agent: "claude"
})
```

Only record detailed learnings when:
- Something required retries or workarounds
- A non-obvious pattern proved effective
- A gotcha was discovered that future runs should know about

For clean, uneventful runs: record a minimal success signal.
