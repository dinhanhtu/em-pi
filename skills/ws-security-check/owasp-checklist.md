# OWASP Top 10 Checklist (2021)

Reference material for `ws-security-check`. Read this when performing the Manual Code Review step
or when you need concrete patterns and examples for a specific OWASP category.

---

### 1. Broken Access Control
**Check for:**
- Missing authorization checks on protected routes/endpoints
- Insecure Direct Object References (IDOR)
- Path traversal vulnerabilities (`../`, absolute paths)
- Missing or improper CORS configuration
- Exposed admin/internal endpoints
- Privilege escalation opportunities
- JWT/session token validation issues

**Examples:**
```javascript
// ❌ BAD: No authorization check
app.get('/api/user/:id', (req, res) => {
  const user = db.getUser(req.params.id);
  res.json(user);
});

// ✅ GOOD: Check ownership
app.get('/api/user/:id', authMiddleware, (req, res) => {
  if (req.user.id !== req.params.id && !req.user.isAdmin) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const user = db.getUser(req.params.id);
  res.json(user);
});
```

### 2. Cryptographic Failures
**Check for:**
- Hardcoded secrets, API keys, passwords in code
- Weak password hashing (MD5, SHA1, plain bcrypt without salt)
- Insecure random number generation
- Unencrypted sensitive data storage
- Missing HTTPS/TLS enforcement
- Weak encryption algorithms (DES, RC4)

**Examples:**
```javascript
// ❌ BAD: Hardcoded secret
const JWT_SECRET = "mysecret123";

// ❌ BAD: Weak hashing
const hash = crypto.createHash('md5').update(password).digest('hex');

// ✅ GOOD: Use environment variables + strong hashing
const JWT_SECRET = process.env.JWT_SECRET;
const hash = await bcrypt.hash(password, 12);
```

### 3. Injection
**Check for:**
- SQL injection (concatenated queries)
- NoSQL injection (unsanitized MongoDB queries)
- Command injection (shell execution with user input)
- XSS (unescaped user input in HTML)
- LDAP, XML, OS command injection
- Template injection

**Examples:**
```javascript
// ❌ BAD: SQL injection
db.query(`SELECT * FROM users WHERE email = '${req.body.email}'`);

// ❌ BAD: Command injection
exec(`ping ${req.query.host}`);

// ✅ GOOD: Parameterized queries
db.query('SELECT * FROM users WHERE email = ?', [req.body.email]);

// ✅ GOOD: Input validation + sanitization
const host = req.query.host.replace(/[^a-zA-Z0-9.-]/g, '');
if (!/^[a-z0-9.-]+$/i.test(host)) throw new Error('Invalid host');
```

### 4. Insecure Design
**Check for:**
- Missing rate limiting on authentication endpoints
- No account lockout after failed attempts
- Unlimited file upload sizes
- Missing input validation at business logic layer
- Insecure password reset mechanisms
- Missing anti-automation (CAPTCHA) on sensitive forms

### 5. Security Misconfiguration
**Check for:**
- Default credentials still in use
- Verbose error messages exposing stack traces
- Unnecessary services/ports exposed
- Missing security headers (CSP, X-Frame-Options, HSTS)
- Directory listing enabled
- Development/debug mode in production
- Outdated software versions

**Examples:**
```javascript
// ❌ BAD: Verbose errors in production
app.use((err, req, res, next) => {
  res.status(500).json({ error: err.stack });
});

// ✅ GOOD: Generic errors, log details
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});
```

### 6. Vulnerable and Outdated Components
**Check for:**
- Outdated npm packages with known CVEs
- Unmaintained dependencies
- Transitive dependency vulnerabilities
- Missing security patches

**Commands to run:**
```bash
npm audit
npm outdated
```

### 7. Identification and Authentication Failures
**Check for:**
- Weak password requirements
- No password complexity enforcement
- Session fixation vulnerabilities
- Missing session timeout
- Insecure password recovery
- No multi-factor authentication option
- Credential stuffing protection missing

### 8. Software and Data Integrity Failures
**Check for:**
- No integrity checks on downloads/updates
- Insecure deserialization
- Missing CI/CD security checks
- No code signing
- Tampered dependencies (supply chain attacks)

### 9. Security Logging and Monitoring Failures
**Check for:**
- Missing audit logs for sensitive operations
- No logging of failed authentication attempts
- Insufficient monitoring/alerting
- Logs containing sensitive data (passwords, tokens)
- No intrusion detection

### 10. Server-Side Request Forgery (SSRF)
**Check for:**
- User-controlled URLs in fetch/HTTP requests
- No whitelist for external requests
- Internal network accessible from user input
- Cloud metadata endpoint access (169.254.169.254)

**Examples:**
```javascript
// ❌ BAD: SSRF vulnerability
app.get('/proxy', async (req, res) => {
  const response = await fetch(req.query.url);
  res.send(await response.text());
});

// ✅ GOOD: URL whitelist
const ALLOWED_DOMAINS = ['api.example.com', 'cdn.example.com'];
app.get('/proxy', async (req, res) => {
  const url = new URL(req.query.url);
  if (!ALLOWED_DOMAINS.includes(url.hostname)) {
    return res.status(400).json({ error: 'Invalid domain' });
  }
  const response = await fetch(url.href);
  res.send(await response.text());
});
```
