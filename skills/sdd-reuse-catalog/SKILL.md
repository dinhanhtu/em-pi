---
name: sdd-reuse-catalog
description: Generate or refresh a catalog of a project's shared constants, enums, services, and utilities, and flag duplicated code that should use them instead of being regenerated — never auto-refactors. Trigger: reuse catalog, duplicate code, duplicated logic, shared constants, enum catalog, DRY audit, stop regenerating the same code, avoid rewriting the same logic.
tags: [sdd, backend, frontend, dry, conventions, documentation]
---

# SDD Reuse Catalog — shared constants/enums/services inventory + duplication flags

A new feature re-declaring a status enum, re-writing a pagination helper, or re-typing a
permission string instead of importing the one the project already has is the most common
source of silent drift. This skill inventories what already exists to reuse and flags literal
code that looks re-typed instead of imported — it never rewrites anything itself.

## Scope

`$ARGUMENTS` (optional): a subdirectory to scope the scan to (monorepo: `backend`, `cms`, etc.);
default is the whole project.

### Step 1 — Detect existing duplication tooling *(always run)*

```bash
fd -iname 'sonar-project.properties' -o -iname '.jscpd.json'
jq '.scripts, .devDependencies | keys' package.json 2>/dev/null | grep -i 'jscpd\|duplicat'
grep -rn 'no-duplicate\|sonarjs/no-duplicate' .eslintrc* eslint.config.* 2>/dev/null
```

Already configured (jscpd, SonarQube duplication metrics, an ESLint duplication rule) → Step 3
reads its existing report/output instead of running a new heuristic scan; never stand up a second
duplication tool alongside one that's already there.

### Step 2 — Inventory reusable primitives *(always run)*

Find the project's shared-code locations: a `constants/`/`enums/` directory or file per module
(`*.constants.ts`, `*.enums.ts`), Prisma `enum` blocks, a `services/`/`lib/`/`utils/`/`shared/`
directory, and any barrel export re-exporting them. For each one found, note: exported name,
file path, and a `grep` count of real import call sites elsewhere in the repo (not just its own
declaration) — this count is what makes it worth cataloging; a constant exported but imported
nowhere else isn't a reuse target.

### Step 3 — Flag duplication candidates

**Tooling found in Step 1** → run it, parse its output for this scope, keep only findings inside
the scanned paths.

**No tooling found** → bounded heuristic scan, not a general-purpose clone detector:
- repeated string/numeric literals (error messages, status strings, permission names, magic
  numbers) appearing in **3 or more files** that are not themselves reads of a Step 2 constant
- near-identical function bodies (same control-flow shape, same few lines, different only in
  variable names) found by name-pattern grep across files in the same resource family (e.g. every
  `*.service.ts` in a module), not a token-level diff across the whole repo — keep the scan cheap
  and the false-positive rate low by only comparing files already grouped by naming convention

For every candidate: list the literal/pattern and its file:line locations, and — only if Step 2
already found a matching shared module — name it as the correct import; otherwise say "no
existing shared home" rather than inventing one. **Never edit the flagged files.**

### Step 4 — Emit the catalog + AGENTS.project.md pointer *(always run)*

Write/refresh `docs/reuse-catalog.md`:
1. **Shared primitives** — one table: name, kind (const/enum/service/util), file, call-site count.
2. **Duplication candidates** — one table: literal/pattern, locations, suggested import (or
   "no existing shared home yet").

Then check the project's `AGENTS.project.md` (create it only if the project already uses the em
`AGENTS.md`-plus-`AGENTS.project.md` split and the latter is simply missing; never touch the
em-managed `AGENTS.md` itself) for an existing pointer. Missing → append one line:
`See docs/reuse-catalog.md for existing constants/enums/services before adding new ones.`
Already present and accurate → leave it. No such convention in this project → skip silently, the
markdown file alone still stands.

### Step 5 — Report *(always run)*

```
♻️  REUSE CATALOG  (scope: <dir | whole project>)
   Duplication tooling: <jscpd | sonarqube | eslint rule | none — heuristic scan used>
   Shared primitives cataloged: <n>  — <short list: constants/enums/services>
   Duplication candidates: <n>  — <short list, each with its suggested import or "no home yet">
   Reuse catalog: <docs/reuse-catalog.md written | refreshed>
   AGENTS.project.md: <pointer added | already present | no such file — skipped>
```

## RULES

- Catalog and flag only — never auto-refactor, never edit a flagged file, never delete a
  "duplicate." That decision belongs to whoever implements the fix.
- Never invent a shared home for a duplication candidate that doesn't already have one; say so.
- Prefer the project's own duplication tooling over the heuristic scan whenever one exists.
- `docs/reuse-catalog.md` is always written; the `AGENTS.project.md` pointer is best-effort —
  never create or edit the em-managed `AGENTS.md`, never invent an `AGENTS.project.md`
  convention a project doesn't already use.
- Idempotent: re-running updates the existing markdown/pointer in place — never a second file.

## Input

$ARGUMENTS
