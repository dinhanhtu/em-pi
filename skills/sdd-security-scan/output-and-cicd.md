# CI/CD Integration and Best Practices

## Integration with CI/CD

`em security-scan` exits 1 on any critical finding, so it can gate a pipeline directly:

```yaml
# .github/workflows/security.yml
name: Security Scan

on: [push, pull_request]

jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 11   # history scan reads the last 10 commits
      - name: Run Security Scan
        run: em security-scan --scope=changed --severity=high
```

## Best Practices

- Run on pre-commit (`--scope=changed`) to catch issues early.
- Fail CI on critical findings; treat high as a review item.
- Schedule a weekly full scan (`em security-scan --deps`).
- Track the finding count over time from `.em-sdd/security-report.json`.
