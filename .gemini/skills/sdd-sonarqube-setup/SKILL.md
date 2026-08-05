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

### Step 3: Generate GitHub Actions Workflow

```javascript
const githubWorkflow = `name: SonarQube Quality Gate

on:
  push:
    branches: [main, develop]
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  sonarqube:
    name: Code Quality Analysis
    runs-on: ubuntu-latest
    
    steps:
      - name: Checkout code
        uses: actions/checkout@v4
        with:
          fetch-depth: 0  # Full history for better analysis

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'

      - name: Install dependencies
        run: npm ci

      - name: Run linter
        run: npm run lint || true

      - name: Run tests with coverage
        run: ${hasJest ? 'npm test -- --coverage --watchAll=false' : hasVitest ? 'npm test -- --coverage' : 'echo "No test framework detected"'}

      - name: SonarQube Scan
        uses: sonarsource/sonarqube-scan-action@master
        env:
          SONAR_TOKEN: \${{ secrets.SONAR_TOKEN }}
          SONAR_HOST_URL: \${{ secrets.SONAR_HOST_URL || 'https://sonarcloud.io' }}

      - name: Quality Gate Check
        uses: sonarsource/sonarqube-quality-gate-action@master
        timeout-minutes: 5
        env:
          SONAR_TOKEN: \${{ secrets.SONAR_TOKEN }}
        with:
          scanMetadataReportFile: .scannerwork/report-task.txt

      - name: Comment PR with results
        if: github.event_name == 'pull_request'
        uses: actions/github-script@v7
        with:
          script: |
            const fs = require('fs');
            const reportPath = '.scannerwork/report-task.txt';
            if (fs.existsSync(reportPath)) {
              const report = fs.readFileSync(reportPath, 'utf8');
              const dashboardUrl = report.match(/dashboardUrl=(.+)/)?.[1];
              if (dashboardUrl) {
                github.rest.issues.createComment({
                  issue_number: context.issue.number,
                  owner: context.repo.owner,
                  repo: context.repo.name,
                  body: \`## SonarQube Analysis Complete 🎯\\n\\n📊 [View Full Report](\${dashboardUrl})\`
                });
              }
            }
`;

fs.mkdirSync('.github/workflows', { recursive: true });
fs.writeFileSync('.github/workflows/sonarqube.yml', githubWorkflow);
console.log('✓ Created .github/workflows/sonarqube.yml');
```

### Step 4: Update package.json Scripts

```javascript
if (packageJson) {
    packageJson.scripts = packageJson.scripts || {};
    
    // Add SonarQube scripts
    packageJson.scripts['sonar'] = 'sonar-scanner';
    packageJson.scripts['sonar:ci'] = 'sonar-scanner -Dsonar.qualitygate.wait=true';
    packageJson.scripts['quality:check'] = 'npm run lint && npm test -- --coverage && npm run sonar:ci';
    
    // Ensure test coverage is enabled
    if (hasJest && !packageJson.scripts.test?.includes('--coverage')) {
        packageJson.scripts['test:coverage'] = 'jest --coverage';
    }
    
    // Add sonar-scanner if not present
    packageJson.devDependencies = packageJson.devDependencies || {};
    if (!packageJson.devDependencies['sonar-scanner']) {
        packageJson.devDependencies['sonar-scanner'] = '^3.1.0';
    }
    
    fs.writeFileSync('package.json', JSON.stringify(packageJson, null, 2));
    console.log('✓ Updated package.json with sonar scripts');
}
```

### Step 5: Generate Quality Gate Configuration (Documentation)

```javascript
const qualityGateDoc = `# Quality Gate Configuration

## Current Quality Gate: ${qualityGate}

### Thresholds

${qualityGate === 'strict' ? `
**Strict Mode** - For production-ready code:
- Coverage on New Code ≥ 90%
- Duplicated Lines ≤ 2%
- Maintainability Rating = A
- Reliability Rating = A
- Security Rating = A
- Security Hotspots Reviewed = 100%
- Blocker Issues = 0
- Critical Issues = 0
` : qualityGate === 'lenient' ? `
**Lenient Mode** - For early development:
- Coverage on New Code ≥ 60%
- Duplicated Lines ≤ 5%
- Maintainability Rating ≤ C
- Reliability Rating ≤ B
- Security Rating ≤ B
- Security Hotspots Reviewed ≥ 80%
` : `
**Balanced Mode** - Recommended default (Sonar way):
- Coverage on New Code ≥ 80%
- Duplicated Lines ≤ 3%
- Maintainability Rating = A
- Reliability Rating = A
- Security Rating = A
- Security Hotspots Reviewed = 100%
`}

### To Apply Quality Gate

**SonarCloud**:
1. Go to https://sonarcloud.io
2. Import your repository
3. Navigate to Quality Gates → Create
4. Copy thresholds above
5. Apply to your project

**Self-Hosted**:
1. Access SonarQube at http://localhost:9000
2. Admin → Quality Gates → Create
3. Add conditions from above
4. Set as default or assign to project

### Monitoring

Check quality gate status:
\`\`\`bash
npm run sonar:ci
# Exit code 0 = passed, 1 = failed
\`\`\`

View results:
- SonarCloud: https://sonarcloud.io/dashboard?id=${projectKey}
- Self-Hosted: http://localhost:9000/dashboard?id=${projectKey}
`;

fs.writeFileSync('docs/SONARQUBE_QUALITY_GATE.md', qualityGateDoc);
console.log('✓ Created docs/SONARQUBE_QUALITY_GATE.md');
```

### Step 6: Generate Docker Compose (Self-Hosted Only)

```javascript
if (platform === 'self-hosted') {
    const dockerCompose = `version: "3"
services:
  sonarqube:
    image: sonarqube:lts-community
    depends_on:
      - db
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: sonar_password_change_me
    volumes:
      - sonarqube_data:/opt/sonarqube/data
      - sonarqube_extensions:/opt/sonarqube/extensions
      - sonarqube_logs:/opt/sonarqube/logs
    ports:
      - "9000:9000"
    networks:
      - sonarnet

  db:
    image: postgres:15
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: sonar_password_change_me
      POSTGRES_DB: sonar
    volumes:
      - postgresql:/var/lib/postgresql
      - postgresql_data:/var/lib/postgresql/data
    networks:
      - sonarnet

volumes:
  sonarqube_data:
  sonarqube_extensions:
  sonarqube_logs:
  postgresql:
  postgresql_data:

networks:
  sonarnet:
    driver: bridge
`;

    fs.writeFileSync('docker-compose.sonarqube.yml', dockerCompose);
    console.log('✓ Created docker-compose.sonarqube.yml');
    
    console.log(`
To start SonarQube:
  docker-compose -f docker-compose.sonarqube.yml up -d
  
Access at: http://localhost:9000
Default credentials: admin / admin (change immediately!)
`);
}
```

### Step 7: Create Setup Guide

```javascript
const setupGuide = `# SonarQube Setup Guide

This project has been configured for SonarQube code quality analysis.

## Quick Start

### Option 1: SonarCloud (Recommended)

1. **Sign up at SonarCloud**:
   \`\`\`bash
   # Visit https://sonarcloud.io
   # Sign in with GitHub
   # Import this repository
   \`\`\`

2. **Get your project key and token**:
   - Project key: \`${projectKey}\`
   - Generate token: Account → Security → Generate Token

3. **Add secrets to GitHub**:
   \`\`\`bash
   # Go to: Settings → Secrets and variables → Actions
   # Add:
   #   SONAR_TOKEN: <your-token>
   #   SONAR_HOST_URL: https://sonarcloud.io
   \`\`\`

4. **Push code to trigger analysis**:
   \`\`\`bash
   git add .
   git commit -m "feat: add SonarQube quality gates"
   git push
   \`\`\`

### Option 2: Self-Hosted${platform === 'self-hosted' ? `

1. **Start SonarQube with Docker**:
   \`\`\`bash
   docker-compose -f docker-compose.sonarqube.yml up -d
   \`\`\`

2. **Access SonarQube**:
   - URL: http://localhost:9000
   - Login: admin / admin
   - **Change password immediately!**

3. **Create project**:
   - Click "Create Project Manually"
   - Project key: \`${projectKey}\`
   - Display name: \`${projectName}\`

4. **Generate token**:
   - My Account → Security → Generate Token
   - Save it securely

5. **Add secrets to GitHub**:
   \`\`\`bash
   # Settings → Secrets → Actions
   #   SONAR_TOKEN: <your-token>
   #   SONAR_HOST_URL: http://your-server:9000
   \`\`\`
` : `

See docs/SONARQUBE_QUALITY_GATE.md for self-hosted setup.
`}

## Local Scanning

Run analysis locally:
\`\`\`bash
# Install dependencies (first time only)
npm install

# Run tests with coverage
npm test -- --coverage

# Run SonarQube scan
npm run sonar
\`\`\`

## Quality Gate Status

View your quality gate status:
- **SonarCloud**: https://sonarcloud.io/dashboard?id=${projectKey}
- **Self-Hosted**: http://localhost:9000/dashboard?id=${projectKey}

## Files Created

- \`sonar-project.properties\` - SonarQube configuration
- \`.github/workflows/sonarqube.yml\` - CI/CD pipeline${platform === 'self-hosted' ? `
- \`docker-compose.sonarqube.yml\` - Self-hosted setup` : ''}
- \`docs/SONARQUBE_QUALITY_GATE.md\` - Quality gate thresholds
- \`docs/SONARQUBE_SETUP.md\` - This file

## Troubleshooting

### Coverage file not found

Ensure your test command generates \`coverage/lcov.info\`:
\`\`\`bash
${hasJest ? 'jest --coverage' : hasVitest ? 'vitest run --coverage' : 'npm test -- --coverage'}
\`\`\`

### Quality gate failed

Check which conditions failed:
1. View the SonarQube dashboard
2. Fix issues (bugs, vulnerabilities, code smells)
3. Add tests to increase coverage
4. Push and re-run analysis

### Token authentication failed

Verify:
- Token is valid (not expired)
- Token has "Execute Analysis" permission
- Secret name matches workflow (\`SONAR_TOKEN\`)

## Next Steps

1. ✅ Push code to trigger first analysis
2. ✅ Review quality gate results
3. ✅ Fix any critical issues
4. ✅ Set up PR decoration for automatic comments
5. ✅ Monitor quality trends over time

## Resources

- [SonarQube Docs](https://docs.sonarqube.org)
- [Quality Gate Guide](./SONARQUBE_QUALITY_GATE.md)
- [SonarCloud](https://sonarcloud.io)
`;

fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/SONARQUBE_SETUP.md', setupGuide);
console.log('✓ Created docs/SONARQUBE_SETUP.md');
```

### Step 8: Add .gitignore Entries

```javascript
const gitignorePath = '.gitignore';
const gitignoreContent = fs.existsSync(gitignorePath) 
    ? fs.readFileSync(gitignorePath, 'utf8') 
    : '';

const sonarEntries = `
# SonarQube
.scannerwork/
.sonar/
`;

if (!gitignoreContent.includes('.scannerwork')) {
    fs.appendFileSync(gitignorePath, sonarEntries);
    console.log('✓ Updated .gitignore with SonarQube entries');
}
```

### Step 9: Install Dependencies

```javascript
console.log('\n📦 Installing sonar-scanner...');
execSync('npm install --save-dev sonar-scanner', { stdio: 'inherit' });
console.log('✓ Installed sonar-scanner');
```

### Step 10: Summary Report

```javascript
console.log(`
┌───────────────────────────────────────────────────────────────┐
│  SonarQube Setup Complete! 🎯                                  │
├───────────────────────────────────────────────────────────────┤
│                                                               │
│  Platform: ${platform === 'cloud' ? 'SonarCloud' : 'Self-Hosted'}                                              │
│  CI/CD: ${ci === 'github' ? 'GitHub Actions' : 'GitLab CI'}                                           │
│  Quality Gate: ${qualityGate}                                       │
│                                                               │
│  Files Created:                                               │
│    ✓ sonar-project.properties                                │
│    ✓ .github/workflows/sonarqube.yml                         │${platform === 'self-hosted' ? `
│    ✓ docker-compose.sonarqube.yml                            │` : ''}
│    ✓ docs/SONARQUBE_SETUP.md                                 │
│    ✓ docs/SONARQUBE_QUALITY_GATE.md                          │
│    ✓ Updated package.json                                    │
│    ✓ Updated .gitignore                                      │
│                                                               │
│  Next Steps:                                                  │
│    1. Set up SonarCloud account (or start Docker)            │
│    2. Add SONAR_TOKEN secret to GitHub                       │
│    3. Push code to trigger first analysis                    │
│    4. Review quality gate results                            │
│                                                               │
│  Documentation:                                               │
│    📖 Setup Guide: docs/SONARQUBE_SETUP.md                   │
│    📊 Quality Gates: docs/SONARQUBE_QUALITY_GATE.md          │
│                                                               │
└───────────────────────────────────────────────────────────────┘

Run \`npm run sonar\` to scan locally (requires SonarQube server)
`);
```

## Error Handling

### No package.json

```javascript
if (!packageJson) {
    console.error('❌ No package.json found. This command works with Node.js projects only.');
    console.error('   For other languages, manually create sonar-project.properties');
    process.exit(1);
}
```

### No Test Framework

```javascript
if (!hasJest && !hasVitest) {
    console.warn('⚠️  No test framework detected (Jest/Vitest)');
    console.warn('   Coverage reporting will be skipped');
    console.warn('   Install Jest: npm install --save-dev jest');
}
```

### Git Not Initialized

```javascript
if (!fs.existsSync('.git')) {
    console.warn('⚠️  Not a git repository. Quality gate analysis works best with git.');
    console.warn('   Initialize git: git init');
}
```

## Testing the Skill

```bash
# Basic setup
/sdd-sonarqube-setup

# SonarCloud with strict quality gate
/sdd-sonarqube-setup --platform=cloud --quality-gate=strict

# Self-hosted with GitLab CI
/sdd-sonarqube-setup --platform=self-hosted --ci=gitlab

# Lenient quality gate for legacy projects
/sdd-sonarqube-setup --quality-gate=lenient
```

## Output Validation

After running, verify:
1. ✅ `sonar-project.properties` exists and is valid
2. ✅ `.github/workflows/sonarqube.yml` exists (if GitHub)
3. ✅ `package.json` has `sonar` scripts
4. ✅ `docs/SONARQUBE_SETUP.md` provides clear instructions
5. ✅ `.gitignore` includes `.scannerwork/`
6. ✅ `sonar-scanner` installed in `node_modules`

## Related Skills

- `/sdd-security-scan` - Run SAST security analysis
- `/sdd-cicd-setup` - Setup full CI/CD pipeline
- `/security` - Scan for OWASP Top 10 vulnerabilities
- `/code-review --fix` - Fix code quality issues

## Version

Created for: em v1.2.0
Date: 2025-05-27
