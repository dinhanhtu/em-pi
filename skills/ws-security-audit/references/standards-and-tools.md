# Tools, standards and limits

## Scanners

| Tool | Role | Install on this host |
|---|---|---|
| semgrep | SAST (OWASP Top 10, security-audit, secrets packs) | pip venv |
| gitleaks | Secrets in the tree and in git history, values masked | release binary, sha256 verified |
| trivy | Dependencies, misconfiguration, secrets, licences | release binary, sha256 verified |
| osv-scanner | Dependency advisories from OSV | release binary, sha256 verified |
| checkov | IaC (Terraform, Dockerfile, Kubernetes, CI) | pip venv |
| nuclei | Template checks: web exposures and misconfiguration; network, ssl, dns on net | release zip, sha256 verified; templates fetched on first use |
| sslyze | TLS protocols, ciphers, certificates, known TLS flaws | pip venv |
| zap | Baseline (passive) and full (active) web scan | official container image, pulled by the user |
| nmap | Ports, service versions, safe NSE incl. `ssl-enum-ciphers` | nixpkgs (no portable binary); `nix build nixpkgs#nmap` fallback |

Install order: release binary with checksum, then pip venv, then nix. On NixOS the managed copy in `~/.local/share/em/security-tools/bin` is used ahead of PATH; override with `EM_SECURITY_TOOLS_DIR`. Cosign signatures are checked only when `cosign` is on PATH.

## Standards in the report

OWASP Top 10:2025, OWASP ASVS 5.0.0, CWE Top 25 (2026), CVSS v4.0 (base scores are as each tool reports them, often v3.1). Each finding carries CWE, OWASP category, CVSS and confidence where the tool gives them; the CWE to OWASP mapping is in `standards.rs` and is a convenience, not a ruling.

## Limits to state in a report

- Coverage depends on installed scanners; read the coverage table.
- The built-in `em-web` checks send only GET (plus one CORS OPTIONS preflight) to the in-scope host, without credentials. The API probe uses a fixed path list and judges each reply by its body, so a catch-all page or JSON 404 is not a finding. It reads a specification only to count routes and never requests a URL found inside one. GraphQL is a plain GET with an introspection query, never a POST. `/.well-known/` is covered only for `api-catalog`; the other well-known paths are public by design.
- CORS: three requests per target URL (foreign origin, `null` origin, preflight). Allow-listed origins produce no finding. Rate-limit headers are not examined.
- Passive web checks see only what is served to an unauthenticated client. They do not test login, authorisation or business logic; that needs a manual test.
- nmap `--cve-lookup` sends detected CPEs to vulners.com; it is off by default.
- Version-based CVE hits are leads: distro back-ports fix CVEs without changing the version string.
- ZAP runs as a container with host networking and cannot be pinned to a validated address, so it is skipped for `--host-header`.
