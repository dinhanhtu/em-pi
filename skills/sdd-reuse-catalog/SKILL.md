---
name: sdd-reuse-catalog
description: Generate or refresh a catalog of a project's shared constants, enums, services, and utilities, and flag duplicated code that should use them instead of being regenerated — never auto-refactors. Trigger: reuse catalog, duplicate code, duplicated logic, shared constants, enum catalog, DRY audit, stop regenerating the same code, avoid rewriting the same logic.
tags: [sdd, backend, frontend, dry, conventions, documentation]
---

# SDD Reuse Catalog — shared constants/enums/services inventory + duplication flags

A new feature re-declaring a status enum, re-writing a pagination helper, or re-typing a permission
string instead of importing the one the project already has is the most common source of silent
drift. `em reuse-catalog` inventories what already exists and flags code that looks re-typed. It
never rewrites anything.

## Run

```bash
em reuse-catalog                 # whole project
em reuse-catalog backend         # one subdirectory (monorepo)
em reuse-catalog --heuristic     # run the heuristic duplication scan even if project tooling exists
```

It writes `docs/reuse-catalog.md` (replaced in place; identical input gives identical bytes) and prints
a summary. Scope: JS/TS/JSX/TSX/MJS source and Prisma `enum` blocks, in files git tracks or would
track. Other languages are not scanned.

## What it does

1. **Tooling check** — `sonar-project.properties`, `.jscpd.json`, a `jscpd`/"duplicat" entry in
   `package.json`, or an ESLint config with `no-duplicate`/`sonarjs`. If found, the heuristic scan is
   **skipped** and the catalog says to use that tool's report; never stand up a second duplication tool.
2. **Shared primitives** — exports from shared locations: `constants/`, `enums/`, `utils/`, `lib/`,
   `shared/`, `helpers/`, `common/`, `services/`, and `*.constants.*`, `*.enums.*`, `*.service.*`
   files, plus Prisma enums. Each gets a kind (const / enum / service / util), file:line and the number
   of other non-test files that mention the name. A name nothing else mentions is not a reuse target, so
   it is counted but not listed. The table lists the 100 most-used.
3. **Duplication candidates** (heuristic, only when no tooling):
   - literals repeated in **3 or more** non-test files: strings of 12+ characters and numbers of 4+
     digits, outside the shared files. A literal equal to an existing string constant names it as the
     import to use; otherwise "no existing shared home yet".
   - **near-identical function bodies**: same control-flow shape differing only in identifiers, strings
     and numbers (40+ tokens, 5+ lines), compared only among files of one naming family
     (`*.service.ts`, `*.routes.ts`, ...). If a copy already lives in a shared location, it is the suggested import.
4. **`AGENTS.project.md` pointer** — if that file exists and has no mention of `reuse-catalog.md`, the
   line `See docs/reuse-catalog.md for existing constants/enums/services before adding new ones.` is
   appended. The file is never created and `AGENTS.md` is never touched.

## After running

Heuristics produce leads. Before reporting a candidate as real, open the locations: repeated literals
such as `1000` or `Content-Type` are often fine, repeated helper bodies usually are not. Report:

```
REUSE CATALOG  (scope: <dir | whole project>)
  Duplication tooling: <tool | none — heuristic scan used>
  Shared primitives cataloged: <n>
  Duplication candidates: <literals n, bodies n> — the ones you confirmed, each with its suggested import or "no home yet">
  Reuse catalog: docs/reuse-catalog.md <written | refreshed>
  AGENTS.project.md: <pointer added | already present | no such file — skipped>
```

## Rules

- Catalog and flag only — never auto-refactor, never edit a flagged file, never delete a "duplicate".
  That decision belongs to whoever implements the fix.
- Never invent a shared home for a candidate that has none; say so.
- Prefer the project's own duplication tooling over the heuristic scan whenever one exists.
- Idempotent: re-running updates `docs/reuse-catalog.md` and the pointer in place, never a second file.

## Input

$ARGUMENTS
