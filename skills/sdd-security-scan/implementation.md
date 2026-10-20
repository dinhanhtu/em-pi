# Scan Implementation Reference

Full JS scan script, severity mapping, and helper functions.
Read this when writing or adapting the scan implementation.

## Implementation

```javascript
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const projectRoot = process.cwd();
const scope = args.scope || 'all';
const severity = args.severity || 'medium';

console.log('🔒 Starting Security Scan...\n');

// 1. SAST - Code Analysis
console.log('📝 Running SAST (Static Analysis)...');
const findings = [];

// Scan for common vulnerabilities
const patterns = {
    sqlInjection: /(?:execute|query|exec)\s*\(\s*["`']?\s*SELECT.*?\+|(?:execute|query)\s*\([^)]*\$\{/gi,
    xss: /innerHTML\s*=|dangerouslySetInnerHTML|document\.write\(/gi,
    commandInjection: /exec\(|execSync\(|spawn\(.*?\+|system\(/gi,
    hardcodedSecrets: /(?:api[_-]?key|password|secret|token)[\s]*[=:]\s*['""][^'""]{8,}/gi,
    pathTraversal: /\.\.\/|\.\.\\|path\.join\([^)]*\.\.\//gi,
    weakCrypto: /Math\.random\(\)|createHash\(['"]md5['"]|createHash\(['"]sha1['"])/gi
};

function scanFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf8');
    const relPath = path.relative(projectRoot, filePath);
    const lines = content.split('\n');
    
    for (const [vulnerability, pattern] of Object.entries(patterns)) {
        let match;
        const regex = new RegExp(pattern.source, pattern.flags);
        while ((match = regex.exec(content)) !== null) {
            const lineNum = content.substring(0, match.index).split('\n').length;
            findings.push({
                file: relPath,
                line: lineNum,
                type: vulnerability,
                severity: getSeverity(vulnerability),
                snippet: lines[lineNum - 1].trim(),
                description: getDescription(vulnerability)
            });
        }
    }
}

// Scan files based on scope
const extensions = ['.js', '.ts', '.jsx', '.tsx', '.py', '.go', '.rb', '.java', '.php'];
function walkDir(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
        const fullPath = path.join(dir, file.name);
        if (file.isDirectory() && !['node_modules', '.git', 'dist', 'build'].includes(file.name)) {
            walkDir(fullPath);
        } else if (file.isFile() && extensions.includes(path.extname(file.name))) {
            scanFile(fullPath);
        }
    }
}

if (scope === 'all') {
    walkDir(projectRoot);
} else if (scope === 'changed') {
    const changed = execSync('git diff --name-only HEAD', { encoding: 'utf8' }).split('\n').filter(Boolean);
    changed.forEach(file => {
        const fullPath = path.join(projectRoot, file);
        if (fs.existsSync(fullPath)) scanFile(fullPath);
    });
}

// 2. Dependency Scanning
console.log('\n📦 Scanning Dependencies...');
const pkgFiles = ['package.json', 'requirements.txt', 'go.mod', 'Gemfile', 'composer.json'];
for (const pkg of pkgFiles) {
    const pkgPath = path.join(projectRoot, pkg);
    if (fs.existsSync(pkgPath)) {
        console.log(`  Checking ${pkg}...`);
        // Use npm audit, pip-audit, go list, bundler-audit, etc.
        try {
            if (pkg === 'package.json') {
                const audit = execSync('npm audit --json', { cwd: projectRoot, encoding: 'utf8' });
                const data = JSON.parse(audit);
                if (data.vulnerabilities) {
                    for (const [name, vuln] of Object.entries(data.vulnerabilities)) {
                        if (getSeverityLevel(vuln.severity) >= getSeverityLevel(severity)) {
                            findings.push({
                                file: pkg,
                                type: 'dependencyVulnerability',
                                severity: vuln.severity,
                                package: name,
                                cve: vuln.via.map(v => v.cve || v).join(', '),
                                description: vuln.via[0]?.title || 'Known vulnerability'
                            });
                        }
                    }
                }
            }
        } catch (e) {
            // npm audit exits with non-zero if vulnerabilities found
            console.log(`  ⚠️  ${pkg}: vulnerabilities detected`);
        }
    }
}

// 3. Secret Detection
console.log('\n🔑 Scanning for Secrets...');
const secretPatterns = {
    awsKey: /AKIA[0-9A-Z]{16}/g,
    githubToken: /ghp_[a-zA-Z0-9]{36}/g,
    genericApiKey: /[a-zA-Z0-9_-]{32,}/g,
    privateKey: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g
};

// Scan git history for secrets (last 10 commits)
try {
    const commits = execSync('git log -10 --all --full-history -- "**/*"', { 
        cwd: projectRoot, 
        encoding: 'utf8' 
    });
    
    for (const [secretType, pattern] of Object.entries(secretPatterns)) {
        const matches = commits.match(pattern);
        if (matches && matches.length > 0) {
            findings.push({
                type: 'secretInHistory',
                severity: 'critical',
                secretType,
                count: matches.length,
                description: `Found ${matches.length} potential ${secretType} in git history`
            });
        }
    }
} catch (e) {
    // Git history scan failed, skip
}

// 4. Generate Report
console.log('\n📊 Security Scan Results\n');
console.log('='.repeat(80));

const grouped = findings.reduce((acc, f) => {
    acc[f.severity] = acc[f.severity] || [];
    acc[f.severity].push(f);
    return acc;
}, {});

const severityOrder = ['critical', 'high', 'medium', 'low'];
for (const sev of severityOrder) {
    if (!grouped[sev]) continue;
    const icon = sev === 'critical' ? '🔴' : sev === 'high' ? '🟠' : sev === 'medium' ? '🟡' : '⚪';
    console.log(`\n${icon} ${sev.toUpperCase()} (${grouped[sev].length})\n`);
    
    for (const finding of grouped[sev].slice(0, 10)) {
        console.log(`  ${finding.file || 'N/A'}${finding.line ? `:${finding.line}` : ''}`);
        console.log(`    Type: ${finding.type}`);
        console.log(`    ${finding.description}`);
        if (finding.snippet) {
            console.log(`    Code: ${finding.snippet.substring(0, 60)}...`);
        }
        console.log();
    }
    
    if (grouped[sev].length > 10) {
        console.log(`  ... and ${grouped[sev].length - 10} more\n`);
    }
}

// Summary
console.log('='.repeat(80));
console.log(`\nTotal Issues: ${findings.length}`);
console.log(`  Critical: ${(grouped.critical || []).length}`);
console.log(`  High: ${(grouped.high || []).length}`);
console.log(`  Medium: ${(grouped.medium || []).length}`);
console.log(`  Low: ${(grouped.low || []).length}`);

// Save report
const reportPath = path.join(projectRoot, '.em-sdd', 'security-report.json');
fs.writeFileSync(reportPath, JSON.stringify({ 
    timestamp: new Date().toISOString(),
    scope,
    findings 
}, null, 2));

console.log(`\n📄 Full report saved: ${reportPath}`);

// Exit code based on severity
if ((grouped.critical || []).length > 0) {
    console.log('\n❌ FAIL: Critical vulnerabilities found');
    process.exit(1);
} else if ((grouped.high || []).length > 0) {
    console.log('\n⚠️  WARNING: High severity vulnerabilities found');
    process.exit(0); // Don't fail build on high, just warn
} else {
    console.log('\n✅ PASS: No critical or high vulnerabilities');
    process.exit(0);
}

function getSeverity(type) {
    const severityMap = {
        sqlInjection: 'critical',
        commandInjection: 'critical',
        xss: 'high',
        hardcodedSecrets: 'critical',
        pathTraversal: 'high',
        weakCrypto: 'medium'
    };
    return severityMap[type] || 'medium';
}

function getSeverityLevel(severity) {
    const levels = { critical: 4, high: 3, medium: 2, low: 1 };
    return levels[severity] || 0;
}

function getDescription(type) {
    const descriptions = {
        sqlInjection: 'Potential SQL injection vulnerability - user input may reach database query',
        xss: 'Cross-site scripting risk - unescaped HTML from user input',
        commandInjection: 'Command injection risk - user input in shell command',
        hardcodedSecrets: 'Hardcoded secret or API key found in source code',
        pathTraversal: 'Path traversal vulnerability - file path constructed from user input',
        weakCrypto: 'Weak cryptography - using deprecated or insecure algorithms'
    };
    return descriptions[type] || 'Security issue detected';
}
```
