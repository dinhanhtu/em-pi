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
5. **Run unit tests** with coverage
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
2. **Run integration tests** (API tests, E2E tests)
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

### GitHub Actions

**File**: `.github/workflows/cicd.yml`

```yaml
name: CI/CD Pipeline

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main]

env:
  NODE_VERSION: '20.x'
  REGISTRY: ghcr.io
  IMAGE_NAME: ${{ github.repository }}

jobs:
  # Stage 1: Build & Test
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Lint code
        run: npm run lint

      - name: Run unit tests
        run: npm test -- --coverage

      - name: Upload coverage
        uses: codecov/codecov-action@v3
        with:
          files: ./coverage/lcov.info

      - name: Build application
        run: npm run build

      - name: Upload build artifacts
        uses: actions/upload-artifact@v3
        with:
          name: build-artifacts
          path: dist/

  # Stage 2: Security Scanning
  security:
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Run SAST
        run: |
          npm install -g eslint-plugin-security
          npx eslint . --ext .js,.ts --format json --output-file sast-report.json
        continue-on-error: true

      - name: Dependency scan
        run: npm audit --audit-level=high

      - name: Secret detection
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}

      - name: Build Docker image
        if: success()
        run: |
          docker build -t ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }} .

      - name: Scan container image
        uses: aquasecurity/trivy-action@master
        with:
          image-ref: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          format: 'sarif'
          output: 'trivy-results.sarif'
          severity: 'CRITICAL,HIGH'

      - name: Upload Trivy results to GitHub Security
        uses: github/codeql-action/upload-sarif@v2
        with:
          sarif_file: 'trivy-results.sarif'

  # Stage 3: Integration Tests
  integration:
    runs-on: ubuntu-latest
    needs: [build, security]
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: testpass
          POSTGRES_DB: testdb
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

      redis:
        image: redis:7
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: ${{ env.NODE_VERSION }}

      - name: Download build artifacts
        uses: actions/download-artifact@v3
        with:
          name: build-artifacts
          path: dist/

      - name: Run integration tests
        env:
          DATABASE_URL: postgresql://postgres:testpass@localhost:5432/testdb
          REDIS_URL: redis://localhost:6379
        run: npm run test:integration

      - name: Run E2E tests
        run: npm run test:e2e

  # Stage 4: Package & Publish
  publish:
    runs-on: ubuntu-latest
    needs: [security, integration]
    if: github.ref == 'refs/heads/main'
    permissions:
      contents: write
      packages: write
    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Log in to Container Registry
        uses: docker/login-action@v2
        with:
          registry: ${{ env.REGISTRY }}
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - name: Extract metadata
        id: meta
        uses: docker/metadata-action@v4
        with:
          images: ${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}
          tags: |
            type=ref,event=branch
            type=semver,pattern={{version}}
            type=sha,prefix={{branch}}-

      - name: Build and push Docker image
        uses: docker/build-push-action@v4
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Generate release notes
        id: release_notes
        run: |
          echo "## Changes" > release-notes.md
          git log --pretty=format:"- %s" $(git describe --tags --abbrev=0)..HEAD >> release-notes.md

      - name: Create GitHub Release
        uses: softprops/action-gh-release@v1
        if: startsWith(github.ref, 'refs/tags/')
        with:
          body_path: release-notes.md
          generate_release_notes: true

  # Stage 5: Deploy to Dev
  deploy-dev:
    runs-on: ubuntu-latest
    needs: publish
    if: github.ref == 'refs/heads/develop'
    environment:
      name: development
      url: https://dev.example.com
    steps:
      - name: Deploy to dev environment
        run: |
          echo "Deploying to dev..."
          # kubectl set image deployment/myapp myapp=${{ env.REGISTRY }}/${{ env.IMAGE_NAME }}:${{ github.sha }}
          # Or: aws ecs update-service --cluster dev --service myapp --force-new-deployment
          # Or: vercel deploy --prod --token=${{ secrets.VERCEL_TOKEN }}

      - name: Run smoke tests
        run: |
          sleep 30  # Wait for deployment
          curl -f https://dev.example.com/health || exit 1

      - name: Notify Slack
        uses: slackapi/slack-github-action@v1
        with:
          payload: |
            {
              "text": "✅ Deployed to Dev: ${{ github.sha }}",
              "blocks": [
                {
                  "type": "section",
                  "text": {
                    "type": "mrkdwn",
                    "text": "*Deployment Success*\n• Environment: Development\n• Commit: ${{ github.sha }}\n• URL: https://dev.example.com"
                  }
                }
              ]
            }
        env:
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK }}

  # Stage 5: Deploy to Staging
  deploy-staging:
    runs-on: ubuntu-latest
    needs: publish
    if: github.ref == 'refs/heads/main'
    environment:
      name: staging
      url: https://staging.example.com
    steps:
      - name: Deploy to staging (Blue-Green)
        run: |
          # Deploy to green environment
          echo "Deploying to green environment..."
          
          # Run smoke tests on green
          echo "Testing green environment..."
          
          # Switch traffic to green
          echo "Switching traffic..."
          
          # Keep blue as rollback target
          echo "Blue environment kept for rollback"

      - name: Run smoke tests
        run: |
          curl -f https://staging.example.com/health || exit 1
          curl -f https://staging.example.com/api/v1/status || exit 1

  # Stage 5: Deploy to Production
  deploy-prod:
    runs-on: ubuntu-latest
    needs: [deploy-staging]
    if: github.ref == 'refs/heads/main'
    environment:
      name: production
      url: https://example.com
    steps:
      - name: Deploy to production (Canary)
        run: |
          # Deploy to 5% of instances
          echo "Starting canary deployment..."
          
          # Monitor for 10 minutes
          echo "Monitoring canary..."
          sleep 600
          
          # Check error rates
          ERROR_RATE=$(curl -s https://metrics.example.com/error_rate)
          if [ "$ERROR_RATE" -gt "1" ]; then
            echo "Error rate too high, rolling back"
            exit 1
          fi
          
          # Gradually increase to 100%
          echo "Promoting canary to 100%..."

      - name: Verify deployment
        run: |
          curl -f https://example.com/health || exit 1
          curl -f https://example.com/api/v1/status || exit 1

      - name: Monitor metrics
        run: |
          # Check Prometheus/CloudWatch/Datadog
          echo "Monitoring metrics for 5 minutes..."
          sleep 300

      - name: Notify stakeholders
        uses: slackapi/slack-github-action@v1
        with:
          payload: |
            {
              "text": "🚀 Deployed to Production: ${{ github.sha }}",
              "blocks": [
                {
                  "type": "section",
                  "text": {
                    "type": "mrkdwn",
                    "text": "*Production Deployment*\n• Commit: ${{ github.sha }}\n• Strategy: Canary\n• URL: https://example.com"
                  }
                }
              ]
            }
        env:
          SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK }}

  # Rollback job (manual trigger)
  rollback:
    runs-on: ubuntu-latest
    if: false  # Only run on workflow_dispatch
    environment:
      name: production
    steps:
      - name: Rollback to previous version
        run: |
          echo "Rolling back to previous version..."
          # kubectl rollout undo deployment/myapp
          # Or switch traffic back to blue environment
```

### GitLab CI

**File**: `.gitlab-ci.yml`

```yaml
stages:
  - build
  - security
  - test
  - package
  - deploy

variables:
  DOCKER_DRIVER: overlay2
  IMAGE_TAG: $CI_REGISTRY_IMAGE:$CI_COMMIT_SHA

# Stage 1: Build
build:
  stage: build
  image: node:20
  cache:
    key: ${CI_COMMIT_REF_SLUG}
    paths:
      - node_modules/
  script:
    - npm ci
    - npm run lint
    - npm test -- --coverage
    - npm run build
  artifacts:
    paths:
      - dist/
      - coverage/
    reports:
      coverage_report:
        coverage_format: cobertura
        path: coverage/cobertura-coverage.xml
  only:
    - main
    - develop
    - merge_requests

# Stage 2: Security
security:sast:
  stage: security
  image: node:20
  script:
    - npm install -g eslint-plugin-security
    - npx eslint . --format json --output-file sast-report.json
  artifacts:
    reports:
      sast: sast-report.json
  allow_failure: false

security:dependencies:
  stage: security
  image: node:20
  script:
    - npm audit --audit-level=high
  allow_failure: false

security:secrets:
  stage: security
  image: zricethezav/gitleaks:latest
  script:
    - gitleaks detect --source . --verbose
  allow_failure: false

security:container:
  stage: security
  image: aquasec/trivy:latest
  script:
    - trivy image --severity HIGH,CRITICAL $IMAGE_TAG
  dependencies:
    - package
  allow_failure: false

# Stage 3: Integration Tests
integration:
  stage: test
  image: node:20
  services:
    - postgres:15
    - redis:7
  variables:
    POSTGRES_DB: testdb
    POSTGRES_USER: test
    POSTGRES_PASSWORD: testpass
    DATABASE_URL: postgresql://test:testpass@postgres:5432/testdb
    REDIS_URL: redis://redis:6379
  script:
    - npm ci
    - npm run test:integration
    - npm run test:e2e
  only:
    - main
    - develop
    - merge_requests

# Stage 4: Package
package:
  stage: package
  image: docker:24
  services:
    - docker:24-dind
  before_script:
    - docker login -u $CI_REGISTRY_USER -p $CI_REGISTRY_PASSWORD $CI_REGISTRY
  script:
    - docker build -t $IMAGE_TAG .
    - docker push $IMAGE_TAG
  only:
    - main
    - develop

# Stage 5: Deploy to Dev
deploy:dev:
  stage: deploy
  image: bitnami/kubectl:latest
  script:
    - kubectl config use-context dev-cluster
    - kubectl set image deployment/myapp myapp=$IMAGE_TAG
    - kubectl rollout status deployment/myapp
  environment:
    name: development
    url: https://dev.example.com
  only:
    - develop

# Stage 5: Deploy to Staging
deploy:staging:
  stage: deploy
  image: bitnami/kubectl:latest
  script:
    - kubectl config use-context staging-cluster
    - kubectl set image deployment/myapp myapp=$IMAGE_TAG
    - kubectl rollout status deployment/myapp
    - sleep 30
    - curl -f https://staging.example.com/health
  environment:
    name: staging
    url: https://staging.example.com
  only:
    - main

# Stage 5: Deploy to Production
deploy:prod:
  stage: deploy
  image: bitnami/kubectl:latest
  script:
    - kubectl config use-context prod-cluster
    # Canary deployment
    - kubectl set image deployment/myapp-canary myapp=$IMAGE_TAG
    - kubectl rollout status deployment/myapp-canary
    - sleep 600  # Monitor canary for 10 minutes
    # Promote to full deployment
    - kubectl set image deployment/myapp myapp=$IMAGE_TAG
    - kubectl rollout status deployment/myapp
  environment:
    name: production
    url: https://example.com
  when: manual
  only:
    - main
```

## Improvements & Best Practices

### 1. Parallel Execution

Run independent stages in parallel:
- Lint + Unit Tests (parallel)
- SAST + SCA + Secret Scan (parallel)
- Build + Security (sequential, then parallel deploy)

### 2. Caching Strategy

**Cache**:
- Dependencies (`node_modules`, `.m2/repository`)
- Docker layers
- Build outputs

**Benefits**:
- 50-70% faster builds
- Reduced bandwidth
- Lower CI costs

### 3. Progressive Deployment

**Canary**:
```
5% → Wait 10min → 25% → Wait 10min → 50% → Wait 10min → 100%
```

**Auto-rollback triggers**:
- Error rate > 1%
- Response time > 500ms (p95)
- CPU usage > 80%
- Memory usage > 80%

### 4. Quality Gates

**Mandatory**:
- ✅ All tests pass
- ✅ Code coverage ≥ 80%
- ✅ No critical vulnerabilities
- ✅ No linting errors

**Optional (warn)**:
- ⚠️ Code coverage < 90%
- ⚠️ High vulnerabilities found
- ⚠️ Large file changes (>1000 lines)

### 5. Secrets Management

**Never commit**:
- API keys
- Database passwords
- Private keys
- OAuth tokens

**Use**:
- GitHub Secrets
- GitLab CI/CD Variables
- HashiCorp Vault
- AWS Secrets Manager
- Azure Key Vault

### 6. Monitoring Integration

**Track**:
- Deployment frequency
- Lead time for changes
- Mean time to recovery (MTTR)
- Change failure rate

**Tools**:
- Datadog
- New Relic
- Prometheus + Grafana
- CloudWatch
- Application Insights

## Next Steps

After running `/sdd-cicd-setup`:

1. **Review generated files** - Customize for your needs
2. **Add secrets** - Configure API keys, credentials
3. **Test pipeline** - Create test PR
4. **Monitor first deploy** - Watch metrics closely
5. **Iterate** - Adjust based on feedback

## Related Commands

- `/sdd-security-scan` - Run security analysis
- `/sdd-test-coverage` - Generate coverage report
- `/sdd-deploy` - Manual deployment command
- `/sdd-rollback` - Rollback to previous version

## Example Output

```
🚀 Generating CI/CD Pipeline...

Platform: GitHub Actions
Environments: dev, staging, production

✅ Created .github/workflows/cicd.yml
✅ Created .github/workflows/security.yml
✅ Created .github/workflows/deploy.yml
✅ Created deployment/kubernetes/deployment.yml
✅ Created deployment/kubernetes/service.yml
✅ Created deployment/kubernetes/ingress.yml

📝 Next steps:
1. Add GitHub Secrets:
   - DOCKER_USERNAME
   - DOCKER_PASSWORD
   - KUBE_CONFIG (base64)
   - SLACK_WEBHOOK
2. Review and customize workflows
3. Create test PR to trigger pipeline
4. Monitor first deployment

🔗 GitHub Actions: https://github.com/your-repo/actions
```
