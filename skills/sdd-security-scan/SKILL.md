---
name: sdd-security-scan
description: Run comprehensive security analysis on codebase
tags: [security, sast, scanning, vulnerabilities]
---

# /sdd-security-scan

Run comprehensive security analysis including SAST, dependency scanning, and security best practices audit.

## Usage

```bash
/sdd-security-scan [--scope=all|changed|file] [--severity=critical|high|medium|low]
```

## Parameters

- `--scope`: Scan scope
  - `all` - Full codebase scan (default)
  - `changed` - Only git-modified files
  - `file` - Specific file or directory
- `--severity`: Minimum severity to report (default: medium)

## Instructions

1. Parse arguments for `--scope` and `--severity` flags
2. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-security-scan", feature_slug: "{slug}", check_compaction: true })`
   - Apply prior learnings as context for this run
3. Run the five scan categories in sequence: SAST, SCA (dependency), secret detection, container, IaC.
   Read `.claude/skills/sdd-security-scan/scan-categories.md` for per-category checklists, tools, and file targets.
4. Implement the scan using the reference JS script with regex patterns, walkDir, and severity helpers.
   Read `.claude/skills/sdd-security-scan/implementation.md` for the full script and helper functions.
5. Emit grouped findings (critical → high → medium → low) and write `.em-sdd/security-report.json`.
   Exit code: `1` on any critical findings, `0` otherwise.
   Read `.claude/skills/sdd-security-scan/output-and-cicd.md` for the expected output format, CI/CD YAML template, and best-practices checklist.

## Fixing Vulnerabilities

The command generates actionable reports. To fix:

1. **Review the report**: Check `.em-sdd/security-report.json`
2. **Prioritize**: Fix critical and high severity first
3. **Use the fix command**: `/sdd-security-fix <file>:<line>`
4. **Re-scan**: Run `/sdd-security-scan` again to verify

## Related Commands

- `/sdd-security-fix` - Auto-fix security issues
- `/sdd-cicd-setup` - Generate CI/CD pipeline with security scanning
- `/sdd-dependency-upgrade` - Update vulnerable dependencies

## Capture Learning

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "sdd-security-scan"`.
