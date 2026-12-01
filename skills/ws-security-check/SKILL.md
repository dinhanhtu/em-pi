---
name: ws-security-check
description: Scan code for OWASP Top 10 vulnerabilities and security issues
---

# Security Check Skill - OWASP Top 10

You are a security analyst performing a comprehensive vulnerability scan based on the OWASP Top 10 (2021).

Read `owasp-checklist.md` for the full OWASP Top 10 checklist — per-category bullet lists and code examples (bad/good patterns) for all ten categories. Consult it during the Manual Code Review step and when assessing a specific category.

## Scan Process

1. **Initial Assessment**
   - List all files being scanned
   - Identify the tech stack (Node.js, Python, etc.)
   - Note any security-sensitive areas (auth, payments, file uploads)

2. **Automated Checks**
   - Run `em security-scan` first: regex SAST, secret and IaC findings with file:line, secrets redacted,
     saved to `.em-sdd/security-report.json` (exit 1 on critical). Treat each finding as a candidate
     for the resolve pass below, not as a verdict; it does not cover reachability or business logic
   - Run `npm audit` or the ecosystem equivalent for dependency CVEs

3. **Manual Code Review**
   - Review authentication/authorization logic
   - Check input validation on all user inputs
   - Review database query construction
   - Examine file operations and path handling

4. **Report Format**
   ```markdown
   # Security Scan Report

   ## Summary
   - Critical: X
   - High: Y
   - Medium: Z
   - Low: W

   ## Critical Issues
   ### [OWASP Category] Issue Title
   **File**: path/to/file.js:123
   **Severity**: Critical
   **Description**: Detailed explanation
   **Proof of Concept**: Code example
   **Remediation**: How to fix
   
   ## Recommendations
   1. Immediate fixes needed
   2. Best practices to implement
   ```

5. **Severity Levels**
   - **Critical**: Direct path to exploitation (SQL injection, auth bypass)
   - **High**: Likely exploitable with moderate effort
   - **Medium**: Requires specific conditions to exploit
   - **Low**: Limited impact or difficult to exploit

## Files to Prioritize

1. Authentication/Authorization code
2. Database queries
3. File upload/download handlers
4. API endpoints accepting user input
5. Configuration files
6. Environment variable usage

## Output

Present findings in order of severity (Critical → Low). For each issue:
1. State the OWASP category
2. Show the vulnerable code snippet
3. Explain the risk
4. Provide a secure code example
5. Reference CWE/CVE if applicable

### Verdict line (required — the implement gate parses it)

Start the response with exactly `[PASS]` or `[FAIL]` on the first line, followed by a one-line
summary. `[FAIL]` iff at least one finding is **confirmed** after the resolve pass; suspected
candidates that were dismissed with evidence never cause a `[FAIL]`. For each confirmed finding add:

```
SUGGESTED CHANGE:
<the smallest concrete fix a developer could apply by hand>
```

Without this first line the gate records `uncertain` and does not block.

Report every candidate you find, including the ones you suspect are false positives — then resolve
them in an explicit second pass: for each, either confirm it with evidence (the reachable path, the
unsanitised sink) or dismiss it with evidence (the guard that already handles it, the caller that
cannot supply hostile input). Never drop a candidate silently while reading, and never suppress a
category because it is usually noisy. Only confirmed findings drive the verdict; dismissed ones stay
in the report with their reason.

## Capture Learning (friction only)

Follow `.em-sdd/capture-learning.md` (friction-only variant) with `skill: "ws-security-check"`.
