---
name: sdd-cicd-setup
description: Generate CI/CD pipeline (build, test, scan, publish) with em cicd init
tags: [cicd, pipeline, devops, deployment]
---

# /sdd-cicd-setup

Write a CI pipeline for the stacks in this project with `em cicd init`. It never guesses: a step is emitted only when the project has what it runs.

## Usage

```bash
em cicd init [--platform github|gitlab] [--services postgres,redis] [--no-secret-scan] [--default-branch main] [--apply] [--force]
```

Dry run by default: prints the stacks found, the file and what writing it would do (`create`, `unchanged`, `exists, kept`), plus notes about anything skipped. `--apply` writes. A pipeline file that already exists with different content is kept unless `--force`. Exit 1 on an error.

- `--platform`: `github` (default) writes `.github/workflows/cicd.yml`; `gitlab` writes `.gitlab-ci.yml`. `jenkins` and `azure` are refused (no template).
- `--services`: attaches Postgres and/or Redis to the test job, with matching `DATABASE_URL` / `REDIS_URL`.
- `--no-secret-scan`: drop the gitleaks job (GitHub: `gitleaks-action` needs a `GITLEAKS_LICENSE` secret on organization-owned repositories).
- `--default-branch`: GitHub push trigger; defaults to `origin/HEAD`, else `main`. GitLab uses `$CI_DEFAULT_BRANCH`.

## What it generates

| Stage | Jobs | Emitted when |
|---|---|---|
| Build & test | one per stack: `node`, `rust`, `python`, `go` | `package.json`, `Cargo.toml`, `pyproject.toml`/`requirements.txt`/`setup.py`, `go.mod` |
| Dependency audit | `<stack>-audit`, parallel | lockfile present (npm/yarn/pnpm, `Cargo.lock`); always for Python and Go |
| Secret scan | gitleaks | unless `--no-secret-scan` |
| Container | build, scan (fails on CRITICAL, reports HIGH), publish | `Dockerfile` at the root |

Node steps are `install`, then `lint`, `test`, `test:integration`, `build` only for scripts `package.json` defines (npm, yarn and pnpm detected from the lockfile). `test:e2e` is never added: it needs browsers and a running app, so the command prints a note and you wire it by hand.

Container flow: GitHub builds, scans, then pushes to GHCR on non-PR runs. GitLab pushes `:$CI_COMMIT_SHA`, scans that image, then promotes it to `:latest` (default branch) or the tag. Pull/merge requests build without pushing.

Not generated, by design: deployment (target-specific), SAST (use `em sonarqube`), release notes (`em release-notes`), monorepo subdirectories (only the project root is inspected).

## Steps

1. `em cicd init` — read the dry run; the notes name every skipped step. Resolve those (commit a lockfile, add a `test` script) or accept them.
2. `em cicd init --apply`, then review the file.
3. Add the CI secrets and variables the pipeline needs (see the `next:` lines). On GitHub, enable Actions package write for GHCR; on GitLab, the container registry must be enabled.
4. Add a deploy job for the real environment. Read `references/deploy.md` (strategies, GitHub and GitLab kubectl jobs, rollback, affected-test gate for pull requests).
5. Open a test PR/MR and watch the first run. Generated pipelines have been linted (`actionlint` for GitHub) but not run on a live runner.

Read `references/pipeline-stages.md` for the stage definitions and `references/best-practices.md` for caching, quality gates, secrets and progressive delivery.

## Rules

- Never hand-write the pipeline when `em cicd init` covers the stack; edit its output instead.
- Never commit a deploy job made of `echo` lines, fixed `sleep` waits or placeholder URLs.
- Pin third-party actions to a commit SHA, as the generated file does for gitleaks and trivy.
