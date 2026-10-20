## What It Scans

### 1. SAST (Static Application Security Testing)

**Checks for**:
- SQL Injection vulnerabilities
- Cross-Site Scripting (XSS)
- Command Injection
- Path Traversal
- Insecure Deserialization
- Hardcoded Secrets/API Keys
- Weak Cryptography
- Authentication/Authorization flaws
- Insecure Random Number Generation
- Buffer Overflows (for compiled languages)

**Tools Used**:
- ESLint security plugins (JavaScript/TypeScript)
- Bandit (Python)
- Gosec (Go)
- Brakeman (Ruby/Rails)
- SonarQube rules (multi-language)

### 2. Dependency Vulnerabilities (SCA)

**Checks for**:
- Known CVEs in dependencies
- Outdated packages with security patches
- License compliance issues
- Malicious packages

**Scans**:
- `package.json` / `package-lock.json` (Node.js)
- `requirements.txt` / `Pipfile.lock` (Python)
- `go.mod` / `go.sum` (Go)
- `Gemfile.lock` (Ruby)
- `composer.json` (PHP)
- `pom.xml` / `build.gradle` (Java)

### 3. Secret Detection

**Checks for**:
- API Keys (AWS, Google, Azure, GitHub, etc.)
- Database credentials
- Private keys (RSA, SSH)
- OAuth tokens
- JWT secrets
- Environment variable leaks

**Pattern matching**:
- Regex patterns for common secret formats
- Entropy analysis for random strings
- File path analysis (.env, config files)

### 4. Container Security (if applicable)

**Checks for**:
- Base image vulnerabilities
- Exposed ports
- Running as root
- Secrets in layers
- Outdated packages

### 5. Infrastructure as Code (IaC)

**Checks for**:
- Open security groups
- Unencrypted storage
- Public buckets
- Missing access controls
- Network misconfigurations

**Scans**:
- Terraform files
- CloudFormation templates
- Kubernetes manifests
- Docker Compose files
