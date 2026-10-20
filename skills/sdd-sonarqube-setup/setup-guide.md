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
