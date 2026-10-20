# Dashboard Audit — Category Checks & Output Template

## Category Commands

### 1. UI Completeness

```bash
# Buttons without matching actions
grep -n "onclick\|window\." public/index.html | grep -v "function\|//"

# Views registered vs view containers
grep -n 'view-' public/js/app.js | head
grep -n 'id="view-' public/index.html
```

Look for:
- API endpoints with no UI control (e.g., has DELETE but no button)
- Actions that exist only in one direction (e.g., "Clear" but no "Re-build")
- Dead references (old `setMode()` calls, broken `router.navigate` paths)
- Inconsistent patterns (some features use router, others use legacy `setMode`)

### 2. Skill/Command Parity

```bash
# Skills without commands (Claude)
for f in .claude/skills/*/SKILL.md; do
  name=$(basename "$(dirname "$f")")
  [ -f ".claude/commands/$name.md" ] || echo "MISSING cmd: $name"
done

# Cross-agent parity
diff <(ls .claude/commands/ | sort) <(ls .gemini/commands/ | sort)

# Model fields correct per agent
grep -rh "^model:" .gemini/skills/ | sort | uniq -c
grep -rh "^model:" .opencode/skills/ | sort | uniq -c
```

### 3. API Consistency

```bash
# All endpoints (em dashboard — vanilla JS)
grep -hnoP '(router|app)\.(get|post|put|delete)\s*\("([^"]+)"' server/internal/routes/*.js server/index.js

# Endpoints referenced in FE but not in BE (or vice versa)
grep -rh "fetch.*api/" public/js/*.js | grep -oP '/api/[a-z/-]+' | sort -u
```

### 4. Docs & Help Accuracy

```bash
# Skills referenced in help/CLI mirror vs actual skills
grep -oP 'sdd-[a-z-]+' public/index.html | sort -u
ls .claude/commands/ | sed 's/.md$//' | sort

# RAG-indexed docs that reference outdated skill lists
grep -rl "sdd-" docs/ | head
```

### 5. Data Consistency

```bash
# Specs with tasks.md but not imported
for dir in specs/*/; do
  slug=$(basename "$dir"); [ -f "$dir/tasks.md" ] || continue
  count=$(sqlite3 .em-sdd/data/lifecycle.db "SELECT COUNT(*) FROM sdd_tasks WHERE feature_slug='$slug';" 2>/dev/null)
  [ "$count" = "0" ] && echo "NOT IMPORTED: $slug"
done

# DB features not matching any spec dir
sqlite3 .em-sdd/data/lifecycle.db "SELECT DISTINCT feature_slug FROM sdd_tasks;" 2>/dev/null | while read slug; do
  [ -d "specs/$slug" ] || echo "ORPHAN IN DB: $slug"
done
```

### 6. Config & Gitignore

```bash
git ls-files --others --ignored --exclude-standard | head
git ls-files | grep -iE "\.env|secret|credential|token" | head
```

---

## Output Template

Save findings to `docs/input/audit-{date}.md`:

```markdown
# Dashboard Audit — {DATE}

## Summary
- Issues found: N
- By severity: N critical, N medium, N low
- By category: N UI, N skills, N API, N docs, N data, N config

## Findings

### [Category]: [Issue title]
- **Severity**: Critical / Medium / Low
- **Where**: file:line or component
- **What**: description of the gap
- **Fix**: suggested fix (one sentence)
- **Feature?**: Yes → capture as `docs/input/<slug>.md` for /sdd-feature | No → direct fix
```

For each finding marked "Feature? Yes", also write a `docs/input/<slug>.md` idea file.
