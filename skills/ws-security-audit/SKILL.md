---
name: ws-security-audit
description: Pre-go-live security audit that runs real open-source scanners (semgrep, gitleaks, trivy, osv-scanner, checkov, nuclei, sslyze, OWASP ZAP, nmap), downloaded on demand, against source code, a live website by URL or IP, or network exposure of an IP or CIDR, on authorised targets only
tags: [security, audit, pentest, scanners, go-live, nmap, zap, nuclei]
---

# /ws-security-audit

Audit your own or a client's assets before go-live with real scanners driven by `em security-audit`. This is not `em security-scan` (a built-in regex pass, skill `sdd-security-scan`) and not the review checklists `ws-security` / `ws-security-check`: here the scanners do the detecting and the output is a merged, de-duplicated, standards-mapped report.

## Rules (non-negotiable)

- Scan only what the user owns or is authorised in writing to test. Ask who owns the target before the first web or net run; never guess a target from context.
- Web and net targets must be named in `--scope` or `.em-sdd/security-audit.toml`. A target outside it is refused with exit 2 and no packet is sent.
- Passive is the default. `--active` sends attack payloads: use it only on a staging copy the user names, never production unless the owner says so.
- Never run DoS, credential brute force or default-login checks; the CLI excludes them and you must not work around that.
- Never paste secret values into chat. Reports mask them; keep it that way.
- Findings are leads. Confirm each against the code or the live system before reporting it as a vulnerability.

## Workflow

1. Confirm the target, who owns it, and the environment (staging or production).
2. `em security-audit doctor`, then `em security-audit install --all` for what is missing (checksum-verified; nixpkgs fallback on NixOS; ZAP is a container pulled only if named).
3. Run the mode that fits:
   - Code: `em security-audit code [PATH]`
   - Website: `em security-audit web <URL|IP-URL> --scope <host|ip|cidr> [--host-header NAME] [--active]`
   - Network: `em security-audit net <IP|host|CIDR> --scope <ip|cidr|host> [--active] [--udp] [--cve-lookup]`
4. Read `.em-sdd/security-audit/<UTC>/report.md`; check the tool coverage table first. A skipped or failed scanner is a gap, not a clean bill.
5. Triage: verify each high or critical, drop false positives with the evidence, and propose a fix per finding (file:line for code, config change for hosts).
6. Verdict: GO, GO WITH CONDITIONS (list them), or NO-GO. Exit code 1 means a finding at or above `--fail-on` (default high) remains.
7. Retest after fixes with the same command and compare the two reports.

Read `references/commands.md` for flags, the safety gate and the output layout, and `references/standards-and-tools.md` for the tools, mappings and known limits.

## Capture Learning

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "ws-security-audit"`.
