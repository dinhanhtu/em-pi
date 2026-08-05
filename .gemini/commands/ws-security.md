---
name: ws-security
description: Scan codebase for OWASP Top 10 vulnerabilities and security issues
---

Perform a security audit of the codebase, checking for common vulnerabilities.

## Scope

$ARGUMENTS — path to scan (default: current directory).

## Checklist

For each category, scan the relevant files and report any findings:

### 1. Injection (SQL, shell, LDAP)
- Unparameterized queries
- String interpolation in SQL or shell commands
- `exec()`/`eval()` with user input

### 2. Broken Authentication
- Hardcoded credentials or API keys
- Weak password hashing (MD5, SHA1 without salt)
- JWT without expiry or signature validation
- Missing rate limiting on auth endpoints

### 3. Sensitive Data Exposure
- Secrets/keys/tokens in source code or config files
- PII logged or returned in API responses
- Sensitive data in URLs or query strings

### 4. Security Misconfiguration
- Debug mode enabled in production config
- CORS `*` wildcards
- Default credentials in config files
- Missing security headers

### 5. Cross-Site Scripting (XSS)
- Unescaped user input rendered in HTML
- `innerHTML` with user-controlled content
- Missing Content-Security-Policy

### 6. Insecure Dependencies
- `npm audit` / `cargo audit` / `pip-audit` findings
- Known-vulnerable dependency versions

### 7. Broken Access Control
- Missing authorization checks before data access
- Insecure direct object references (IDOR)
- Privilege escalation paths

## Output format

```
### [CRITICAL] Hardcoded API key
File: src/config.ts:14
Issue: API key literal in source code
Fix: Move to environment variable

### [HIGH] SQL injection
File: src/db/users.ts:42
Issue: String interpolation in query
Fix: Use parameterized query

### [INFO] npm audit
3 moderate, 0 high, 0 critical
```

Severity: CRITICAL > HIGH > MEDIUM > LOW > INFO

## Rules

- Search for real patterns, not just keywords — verify context before reporting
- Run `npm audit` / `cargo audit` / `pip-audit` where applicable
- Report file:line for every finding
- If nothing found, say so explicitly
