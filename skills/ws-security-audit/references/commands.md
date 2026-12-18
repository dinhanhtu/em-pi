# em security-audit: commands, safety gate, output

## Subcommands

| Command | Purpose |
|---|---|
| `doctor` | Installed, outdated or missing scanners, versions, paths |
| `install [tool...] [--all] [--upgrade]` | Download missing scanners; `--all` is every CLI scanner (not the ZAP image) |
| `code [PATH] [--tools a,b] [--semgrep-config X] [--fail-on S] [--tool-timeout N]` | semgrep, gitleaks (tree and history), trivy, osv-scanner, checkov |
| `web <URL> --scope S [--host-header N] [--active] [--tools nuclei,sslyze,zap] [--rate N] [--max-time N]` | Built-in header, cookie, CORS (3 requests), exposed API docs/spec/health/metrics/GraphQL-GET, JSON cache-control and exposed-file checks, then nuclei, sslyze, ZAP |
| `net <TARGET> --scope S [--active] [--udp] [--allow-large] [--cve-lookup] [--tools nmap,nuclei]` | nmap top 1000 TCP ports with service detection and safe NSE, then nuclei network, ssl and exposure templates on what was found |
| `report [RUN] [--json]` | Print a past report (default latest) |

Common to web and net: `--i-am-authorised` (record ownership non-interactively), `--i-accept-active-scan` (second confirmation for `--active`), `--fail-on critical|high|medium|low|info`.

## Safety gate (code in `rust-core/src/security_audit/gate.rs`)

- Scope entries: host names, IPs, CIDRs, from `--scope` or `authorized_hosts` / `authorized_cidrs` in `.em-sdd/security-audit.toml`. Loopback and private targets need an entry too.
- A target outside scope: exit 2 before any request or packet. A host name that resolves outside the authorised addresses is refused when scope is given as IPs or CIDRs; with host-only scope it is allowed with a warning to check CDNs and shared hosting.
- CIDR targets must be fully inside an authorised range; /24 maximum (`--allow-large`: /16). Neighbouring hosts are never scanned.
- Ownership is confirmed once per target (interactive prompt, or `--i-am-authorised`) and recorded in the toml.
- `--active` needs `--i-accept-active-scan` or a typed target every run; it is never recorded.
- Redirects are checked hop by hop and never followed off-scope. Passive web records the redirect as an info finding; active web exits 2.
- Defaults: web 10 requests/s (max 50), 900 s total; net nmap `-T3`, `--max-rate 100`, 1800 s total. UDP only with `--udp` and root.
- `--host-header NAME` is for a URL whose host is an IP: connects to that IP, presents NAME as Host and SNI. ZAP is skipped in that mode.

## Output

`.em-sdd/security-audit/<UTC timestamp>/` holds `raw/` (each scanner's own output and stderr log), `report.json` (normalised findings, coverage, ports) and `report.md`. Add `.em-sdd/security-audit/` to `.gitignore`.

Exit codes: 0 clean at the threshold, 1 finding at or above `--fail-on`, 2 usage or safety refusal.
