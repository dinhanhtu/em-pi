# Pipeline Best Practices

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
