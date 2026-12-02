---
name: ws-skill-to-cli
description: Turn the deterministic part of a skill (long shell/python recipes, MCP-tool calls, copy-verbatim scripts) into an `em` subcommand and rewrite the skill to call it. Trigger: skill to script, skill to command, convert skill to em command, move recipe into the CLI, replace inline python in a skill, what else can be an em command.
tags: [workspace, skills, cli, refactor]
---

# Skill → `em` command

A skill is for judgment. A recipe an agent copies verbatim, a pipeline of `grep | sort | tail`, an
inline `python3 -` gate, or a call to an MCP tool that only wraps em code is a command waiting to
exist: it runs identically every time, costs no tokens, needs no python or jq on the machine, and
can be tested. Convert that half; leave the judgment in the skill.

`$ARGUMENTS` = a skill name to convert, or empty to survey all skills.

## 1. Survey

Rank skills by shell lines in fenced blocks, then read the top ones' blocks:

```bash
cd .claude/skills && python3 - <<'PY'
import os,re,glob
rows=[]
for d in sorted(os.listdir('.')):
    n=0
    for f in glob.glob(d+'/**/*.md',recursive=True):
        for m in re.finditer(r'```(?:bash|sh|shell)\n(.*?)```',open(f).read(),re.S):
            n+=len([l for l in m.group(1).splitlines() if l.strip() and not l.strip().startswith('#')])
    if n: rows.append((n,d))
for n,d in sorted(rows,reverse=True)[:30]: print(n,d)
PY
em --help      # an `em` command may already do it: replace the recipe, write no code
```

Also grep skills for MCP tool names (`search_project`, `mcp_run`, `import_tasks`, `index_project`):
`required_tools:` frontmatter lines are declarations, not call sites — leave them.

## 2. Decide: convert or leave

Convert when all hold: same input gives the same output; no model judgment in the middle; the
result is a file, a report, or an exit code. Typical wins: coverage and drift checks, ID/number
allocation, inventories, version bumps, DB backfills, anything with a "copy this script verbatim"
note.

Leave as a skill or manual step: prose generation, review verdicts, template authoring, anything
outward-facing (`git push`, `gh release create`, publish, posting to Jira/Teams), secrets and SSH
tunnels, and services em does not own (a separate memory store). Convert only the deterministic
half of a mixed skill (e.g. evidence gathering) and keep the verdict with the reviewer.

Before writing code, check the recipe's own bugs: a `sed` that also hits dependency lines, a `ls`
that fails on an empty dir. The command should fix them, not port them.

## 3. Design the command

- **Name:** `em <verb-noun>`, or a subcommand of an existing group (`em check …`, `em behaviors …`,
  `em worktree …`, `em release …`). Do not add a flag to an unrelated command.
- **Write nothing by default** when the action changes files, git state, or the DB: dry run prints
  the plan; `--apply` performs it. Read-only reports may write their documented artifact.
- **Exit codes:** `1` only for a real failure of the check (`DRIFT`, `MISSING`, critical gap).
  Informational states (`SKIP`, `ORPHAN`, `N/A`) exit 0. `2`/error text for bad input.
- **Reuse, do not re-implement:** when an MCP tool already holds the logic, make the CLI a thin
  wrapper over the same `rust-core` function so both paths stay identical.
- **Refuse over guess:** ambiguous or inconsistent input (disagreeing version files, a minified
  file line-local editing cannot handle) is an error that names the cause, never a silent skip.
- **Never raw-SQL `lifecycle.db`** from a skill or a command; go through the repo types, and back
  the DB up before any bulk write.
- Output: lead with the result, then one line per finding; secrets redacted.

## 4. Implement

Logic in `rust-core/src/<name>/mod.rs` (+ `tests.rs`), a thin printer in
`rust-cli/src/commands/<name>.rs`, wiring in `cli/group_*.rs`, `dispatch/<group>.rs`, `commands/mod.rs`, `lib.rs`.
Step-by-step with the build, lint and mirror-sync gotchas: `references/implementation.md`.

Tests defend observable contracts: bad input is refused, dry run writes nothing, the original bug
(the clobbered dependency line, the empty directory) stays fixed. No tests of wiring or help text.

## 5. Rewrite the skill

1. Replace the recipe with the command and its flags; say what it prints and what its exit code
   means. Delete the script file or reference section it supersedes, and every link to it.
2. Keep a one-line pointer for cases the command does not cover (hand edits, other ecosystems).
3. Replace MCP calls in prose with the command; leave `required_tools:` alone unless the tool is
   truly unused, since the opencode mirror keeps that field.
4. Where an old recipe had a known defect, say so in one sentence so nobody restores it.
5. Mirror: `em sync-skills --pi <em-pi>/skills`, then `cargo build -p rust-cli` to re-embed templates.

## 6. Verify and hand off

Run after the last edit and name each in the report: `cargo clippy --all -- -D warnings`, the new
module's tests, `cargo build -p rust-cli`, a smoke run of every new flag in a throwaway directory
(dry run, apply, each refusal), `em sim skills lint`, `em skills-help --check`.

Report: the outcome first; commands added; skills rewritten; what was surveyed and deliberately
left, with the reason; what was not exercised. Commit locally; push only when asked.
