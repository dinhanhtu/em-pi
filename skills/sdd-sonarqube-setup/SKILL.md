---
name: sdd-sonarqube-setup
description: Generate SonarQube configuration with quality gates for continuous code analysis
---

# SonarQube Setup Skill

Automatically generate SonarQube configuration files with Quality Gates for continuous code quality monitoring.

## Skill Overview

This skill sets up SonarQube static code analysis with:
- **sonar-project.properties** - Project configuration
- **GitHub Actions workflow** or **GitLab CI** - CI/CD integration
- **Quality Gate** configuration - Pass/fail criteria
- **Docker Compose** (optional) - Self-hosted SonarQube
- **package.json scripts** - Local scanning commands

## Parameters

```bash
/sdd-sonarqube-setup [--platform=cloud|self-hosted] [--ci=github|gitlab] [--quality-gate=strict|balanced|lenient]
```

**Defaults**:
- `platform`: cloud (SonarCloud)
- `ci`: github
- `quality-gate`: balanced

## Implementation Steps

### Step 1: Detect Project Type

```javascript
const projectRoot = process.cwd();
const packageJson = fs.existsSync('package.json') ? JSON.parse(fs.readFileSync('package.json', 'utf8')) : null;

const isTypeScript = fs.existsSync('tsconfig.json');
const hasJest = packageJson?.devDependencies?.jest || packageJson?.dependencies?.jest;
const hasVitest = packageJson?.devDependencies?.vitest;

console.log(`Detected: ${isTypeScript ? 'TypeScript' : 'JavaScript'} project with ${hasJest ? 'Jest' : hasVitest ? 'Vitest' : 'no test framework'}`);
```

### Step 2: Generate sonar-project.properties

```javascript
const projectName = packageJson?.name || path.basename(projectRoot);
const projectKey = projectName.replace(/[^a-zA-Z0-9_-]/g, '-');

const sonarConfig = `# Project identification
sonar.projectKey=${projectKey}
sonar.projectName=${projectName}
sonar.projectVersion=${packageJson?.version || '1.0.0'}

# Source code location
sonar.sources=src,lib,core,server,public
sonar.tests=tests,__tests__
sonar.test.inclusions=**/*.test.${isTypeScript ? 'ts' : 'js'},**/*.spec.${isTypeScript ? 'ts' : 'js'}

# Exclude patterns
sonar.exclusions=**/node_modules/**,**/dist/**,**/build/**,**/coverage/**,**/*.min.js,**/vendor/**,**/.next/**

# Coverage report path
sonar.${isTypeScript ? 'typescript' : 'javascript'}.lcov.reportPaths=coverage/lcov.info

# Language-specific settings
sonar.sourceEncoding=UTF-8

# Quality Gate
sonar.qualitygate.wait=true
sonar.qualitygate.timeout=300
`;

fs.writeFileSync('sonar-project.properties', sonarConfig);
console.log('✓ Created sonar-project.properties');
```

### Step 3–7: Generate workflow, config, Docker Compose, and setup guide

Read `.claude/skills/sdd-sonarqube-setup/workflow-templates.md` for the GitHub Actions workflow, package.json scripts, quality gate config (documentation), and Docker Compose template.

Read `.claude/skills/sdd-sonarqube-setup/setup-guide.md` for the full setup guide (Quick Start options, local scanning, quality gate status, files created, troubleshooting, and next steps).
