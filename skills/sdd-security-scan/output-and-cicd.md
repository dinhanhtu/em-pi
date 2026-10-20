# Output Format, CI/CD Integration, and Best Practices

Read this for the expected console output format, CI/CD pipeline template, and best-practice checklist.

## Output Example

```
🔒 Starting Security Scan...

📝 Running SAST (Static Analysis)...
  Scanning 127 files...

📦 Scanning Dependencies...
  Checking package.json...
  ⚠️  package.json: vulnerabilities detected

🔑 Scanning for Secrets...
  Checking git history...

📊 Security Scan Results

================================================================================

🔴 CRITICAL (2)

  src/database/query.js:45
    Type: sqlInjection
    Potential SQL injection vulnerability
    Code: db.execute(`SELECT * FROM users WHERE id = ${userId}`)

  src/config.js:12
    Type: hardcodedSecrets
    Hardcoded secret or API key found in source code
    Code: const API_KEY = "sk_live_1234567890abcdef"

🟠 HIGH (5)

  src/admin/panel.jsx:89
    Type: xss
    Cross-site scripting risk - unescaped HTML from user input
    Code: <div dangerouslySetInnerHTML={{ __html: userComment }} />

  ... and 4 more

🟡 MEDIUM (12)

  src/crypto/hash.js:23
    Type: weakCrypto
    Weak cryptography - using deprecated algorithms
    Code: crypto.createHash('md5').update(password)

  ... and 11 more

================================================================================

Total Issues: 19
  Critical: 2
  High: 5
  Medium: 12
  Low: 0

📄 Full report saved: .em-sdd/security-report.json

❌ FAIL: Critical vulnerabilities found
```

## Integration with CI/CD

Add to your pipeline:

```yaml
# .github/workflows/security.yml
name: Security Scan

on: [push, pull_request]

jobs:
  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Run Security Scan
        run: |
          em security-scan --scope=changed --severity=high
```

## Best Practices

✅ **Run on pre-commit**: Add as git hook to catch issues early
✅ **Fail CI on critical**: Block merges with critical vulnerabilities
✅ **Regular scans**: Schedule weekly full scans
✅ **Track trends**: Monitor vulnerability count over time
✅ **Educate team**: Share security findings in stand-ups
