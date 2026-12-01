---
name: sdd-cicd-setup
description: Generate CI/CD pipeline with Build → Scan → Deploy workflow
tags: [cicd, pipeline, devops, deployment]
---

# /sdd-cicd-setup

Generate a production-ready CI/CD pipeline with security scanning, testing, and deployment stages.

## Usage

```bash
/sdd-cicd-setup [--platform=github|gitlab|jenkins|azure] [--env=dev|staging|prod]
```

## Parameters

- `--platform`: CI/CD platform (default: github)
  - `github` - GitHub Actions
  - `gitlab` - GitLab CI
  - `jenkins` - Jenkins Pipeline
  - `azure` - Azure DevOps
- `--env`: Target environment (default: all)

## Pipeline Stages

### Stage 1: Build & Test (5-10 mins)

Checkout, setup env, install deps, lint, build artifacts, and run tests. On PRs run only affected tests via the `test-impact` skill (`em test-impact run --base origin/$BASE --tier unit,integration,regression`, full suite on exit code 2); full suite on tags, nightly, manual runs — a large suite must never be the per-PR gate.

Read `references/pipeline-stages.md` §1

### Stage 2: Security Scanning (3-5 mins)

SAST, SCA, secret detection, container scan, and IaC scan via ESLint Security/Bandit/Trivy/Checkov and similar. Fail on Critical, warn on High, pass with Medium/Low only.

Read `references/pipeline-stages.md` §1

### Stage 3: Integration Tests (5-15 mins)

Spin up ephemeral services, run API and E2E tests, performance, and accessibility checks. E2E on PRs is the affected subset (`em test-impact run --base origin/$BASE --tier e2e`), the whole E2E suite only nightly.

Read `references/pipeline-stages.md` §2

### Stage 4: Package & Publish (2-5 mins)

Version tagging, production build, artifact signing, registry push, and release notes generation.

Read `references/pipeline-stages.md` §2

### Stage 5: Deploy (5-20 mins)

Strategies: blue-green, canary (5% → 100%, auto-rollback), rolling.

Read `references/pipeline-stages.md` §3

### Stage 6: Post-Deploy Validation (2-5 mins)

Synthetic monitoring, metrics verification, log check (first 5 minutes), and stakeholder notification.

Read `references/pipeline-stages.md` §2

## Generated Pipeline Files

Read `templates-github-actions.md` for the full GitHub Actions YAML template.

Read `templates-gitlab-ci.md` for the full GitLab CI YAML template.

Read `best-practices.md` for improvements & best practices, next steps, and an example output block.
