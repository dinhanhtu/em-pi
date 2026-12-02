---
name: sdd-sonarqube-setup
description: Generate SonarQube configuration with quality gates for continuous code analysis
---

# SonarQube Setup

`em sonarqube` detects the project and writes its SonarQube setup. Dry run by default.

```bash
em sonarqube [--platform cloud|self-hosted] [--ci github] [--quality-gate strict|balanced|lenient]            # prints the plan, writes nothing
em sonarqube [--platform …] [--quality-gate …] --apply          # writes the files
# --force   overwrite a file that already exists with different content (default: keep it)
```

Defaults: `cloud`, `github`, `balanced`. Run from the project root.

## What it detects and writes

Detects `package.json` (name, version, Jest/Vitest), `tsconfig.json`, `package-lock.json`, and which of `src lib core server public` / `tests __tests__ test` exist. Writes:

| File | Notes |
|---|---|
| `sonar-project.properties` | Lists only the source/test directories that exist. |
| `.github/workflows/sonarqube.yml` | Node steps only when there is a `package.json`; `npm ci` and the npm cache only when there is a `package-lock.json`. |
| `docs/SONARQUBE_QUALITY_GATE.md` | Thresholds for the chosen gate. |
| `docs/SONARQUBE_SETUP.md` | SonarCloud / self-hosted quick start. |
| `docker-compose.sonarqube.yml` | `--platform self-hosted` only. |
| `package.json` | Adds `sonar`, `sonar:ci`, `quality:check` scripts and the `@sonar/scan` dev dependency; existing scripts, key order and indentation are kept. |
| `.gitignore` | Adds `.scannerwork/` and `.sonar/`. |

Each file prints as `create`, `update`, `overwrite`, `unchanged`, or `exists, kept`. The command never runs `npm install`; run it after `--apply`.

## After applying

1. `npm install` (installs the scanner).
2. Add `SONAR_TOKEN` (and `SONAR_HOST_URL` for self-hosted) as CI secrets.
3. Push to trigger the first analysis and review the gate result.

## Limits

- `--ci gitlab` is refused: there is no GitLab template. Add a `sonar-scanner` job to `.gitlab-ci.yml` (see `sdd-cicd-setup`) and reuse the generated `sonar-project.properties`.
- Only npm projects get package scripts. Other stacks get the properties file, a Node-free workflow and the docs; point `sonar.sources` and the coverage report at the project's own paths by hand.
- Known defects of the old JS recipe, fixed in the command, so do not restore them: nonexistent `sonar.sources`/`sonar.tests` directories (the scanner aborts), the ignored `sonar.typescript.lcov.reportPaths` key, `cache: 'npm'` with no lockfile, `context.repo.name` in the PR comment, and both Sonar actions pinned to `@master`.
