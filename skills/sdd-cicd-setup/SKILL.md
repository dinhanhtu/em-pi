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

**Steps**:
1. **Checkout code** from repository
2. **Setup environment** (Node.js, Python, Go, etc.)
3. **Install dependencies** (`npm install`, `pip install`, etc.)
4. **Lint code** (ESLint, Pylint, golangci-lint)
5. **Run tests**: on pull requests only the tests the diff can affect (the `test-impact` skill:
   `impact.py run --base origin/$BASE --tier unit,integration,regression`, falling back to the full suite on
   exit code 2); the full suite on tags, nightly schedule and manual runs. A large suite must never be the
   per-PR gate. Coverage is reported for the selected scope and labelled as such.
6. **Build artifacts** (compile, bundle, package)

**Outputs**:
- Compiled/bundled code
- Test coverage report (target: >80%)
- Build artifacts (Docker images, binaries, packages)

### Stage 2: Security Scanning (3-5 mins)

**Steps**:
1. **SAST** - Static code analysis
2. **SCA** - Dependency vulnerability scan
3. **Secret detection** - Check for leaked credentials
4. **Container scan** - Scan Docker images for vulnerabilities
5. **IaC scan** - Validate infrastructure code

**Tools**:
- SAST: ESLint Security, Bandit, Gosec, SonarQube
- SCA: npm audit, Snyk, OWASP Dependency-Check
- Secrets: GitLeaks, TruffleHog
- Container: Trivy, Grype, Clair
- IaC: Checkov, tfsec, kics

**Gates**:
- ❌ **Fail on**: Critical vulnerabilities
- ⚠️ **Warn on**: High vulnerabilities
- ✅ **Pass with**: Medium/Low only

### Stage 3: Integration Tests (5-15 mins)

**Steps**:
1. **Spin up services** (databases, APIs, caches)
2. **Run integration tests** (API tests, E2E tests); E2E on PRs is the affected subset
   (`impact.py run --base origin/$BASE --tier e2e`), the whole E2E suite only nightly
3. **Performance tests** (load testing, stress testing)
4. **Accessibility tests** (WCAG compliance)

**Environments**:
- Ephemeral test environment per PR
- Database seeded with test data
- External services mocked

### Stage 4: Package & Publish (2-5 mins)

**Steps**:
1. **Version tagging** (semantic versioning)
2. **Build production artifacts**
3. **Sign artifacts** (code signing, checksum)
4. **Push to registry** (Docker Hub, npm, PyPI, Nexus)
5. **Generate release notes** (changelog from commits)

### Stage 5: Deploy (5-20 mins)

**Deployment Strategy**:

**A. Blue-Green Deployment**
- Deploy to green environment
- Run smoke tests
- Switch traffic from blue to green
- Keep blue as rollback target

**B. Canary Deployment**
- Deploy to 5% of instances
- Monitor metrics for 10 minutes
- Gradually increase to 100%
- Auto-rollback on errors

**C. Rolling Deployment**
- Deploy to instances sequentially
- Wait for health checks
- Continue to next batch
- Zero-downtime update

**Steps**:
1. **Pre-deploy checks** (previous version healthy, resources available)
2. **Deploy application** (Kubernetes, Docker, VM, Serverless)
3. **Run smoke tests** (health endpoints, critical paths)
4. **Monitor metrics** (error rate, latency, CPU, memory)
5. **Update DNS/Load balancer** (if blue-green)

### Stage 6: Post-Deploy Validation (2-5 mins)

**Steps**:
1. **Synthetic monitoring** (Ping critical endpoints)
2. **Verify metrics** (Prometheus, CloudWatch, Datadog)
3. **Check logs** (No errors in first 5 minutes)
4. **Notify stakeholders** (Slack, email, PagerDuty)

## Generated Pipeline Files

Read `templates-github-actions.md` for the full GitHub Actions YAML template.

Read `templates-gitlab-ci.md` for the full GitLab CI YAML template.

Read `best-practices.md` for improvements & best practices, next steps, and an example output block.
