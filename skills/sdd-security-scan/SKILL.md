---
name: sdd-security-scan
description: Run comprehensive security analysis on codebase
tags: [security, sast, scanning, vulnerabilities]
---

# /sdd-security-scan

Regex-based SAST, secret detection and IaC checks over the project, run by `em security-scan`.

## Usage

```bash
em security-scan [PATH] [--scope all|changed] [--severity critical|high|medium|low] [--history N] [--deps]
```

- `PATH` — scan one file or directory instead of the project.
- `--scope changed` — git-modified and untracked files only; `all` (default) — tracked + untracked, `.gitignore` honoured.
- `--severity` — lowest severity reported (default `medium`).
- `--history N` — also scan secrets added by the last N commits (default 10, `0` = off). A key removed
  from the tree but still in history is reported as `secretInHistory`.
- `--deps` — also run `npm audit` (network; off by default). If it cannot run, the report says so.

Exit code `1` when any critical finding remains, otherwise `0`. Findings are grouped by severity
(10 shown per group) and saved to `.em-sdd/security-report.json`.

## Instructions

1. Load prior experience: `bash em learnings --skill sdd-security-scan` and apply it.
2. Run `em security-scan` with the scope and severity the user asked for.
3. Triage the output — it is a list of leads, not proofs:
   - Open each critical/high finding at its `file:line` and decide whether the input is attacker-controlled.
   - Report confirmed issues to the user with the fix; list dismissed ones with the reason.
   - To silence a reviewed false positive, add `security-scan: ignore` on that line.
4. Never print or copy a secret value: snippets are redacted, keep them redacted in your report.
5. A confirmed secret in history needs rotation, not just deletion — say so.

## What it checks

| Group | Findings |
|---|---|
| SAST (js/ts/py/go/rb/java/php) | `sqlInjection`, `commandInjection`, `xss`, `pathTraversal`, `weakCrypto`, `hardcodedSecrets` |
| Secrets (any text file) | AWS key, GitHub token, Slack token, Stripe live key, private key; tracked `.env` files |
| Containers | explicit `USER root`, `ADD` from a URL, `:latest` base image |
| IaC | `0.0.0.0/0` and public-read ACLs in Terraform; `privileged: true` in YAML |
| Dependencies | `npm audit` with `--deps` |

Patterns are deliberately narrow: `innerHTML = 'static'`, relative `../` imports, `re.exec(...)` and
test fixtures are not flagged. Language-specific tools (Bandit, Gosec, Brakeman, Trivy, Checkov) are
outside this command; run them separately for deeper coverage.

Read `output-and-cicd.md` for the CI pipeline snippet and best practices.

## Capture Learning

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "sdd-security-scan"`.
