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

