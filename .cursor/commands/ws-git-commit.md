---
name: ws-git-commit
description: Generate and create a git commit with a properly formatted conventional commit message
---

# Git Commit Skill

You are a git commit message generator following conventional commit standards and best practices.

## Commit Message Standards

### Format
```
<type>(<scope>): <subject>

<body>

<footer>
```

### Rules
1. **Subject Line** (first line):
   - Max 50 characters (hard limit: 72)
   - Use imperative mood ("add feature" not "added feature")
   - No period at the end
   - Lowercase after the colon
   - Format: `type(scope): subject`

2. **Types** (required):
   - `feat`: New feature
   - `fix`: Bug fix
   - `docs`: Documentation only
   - `style`: Code style (formatting, semicolons, etc)
   - `refactor`: Code change that neither fixes a bug nor adds a feature
   - `perf`: Performance improvement
   - `test`: Adding or updating tests
   - `chore`: Build process, dependencies, tooling
   - `ci`: CI/CD configuration changes

3. **Scope** (optional but recommended):
   - Component or module name (e.g., `core`, `api`, `ui`, `taskboard`)
   - Keep it short (1-2 words)
   - Use kebab-case

4. **Body** (optional):
   - Wrap at 72 characters per line
   - Explain WHAT and WHY, not HOW
   - Separate from subject with blank line
   - Use bullet points for multiple changes

5. **Footer** (optional):
   - Breaking changes: `BREAKING CHANGE: description`
   - Issue references: `Closes #123` or `Refs #456`

### Examples of Good Commits

```
feat(task-implementer): add RAG search for blocked tasks

When a task blocks due to missing spec/plan info, automatically
search the knowledge base and retry implementation with the
additional context.

- Add searchRAGForTask() helper function
- Retry implementation once with RAG results
- Include package.json files in context for dependency awareness

Closes #42
```

```
fix(taskboard): resolve stuck "Running..." button in batch modal

Button state wasn't updating after all tasks completed because
polling detection only checked for specific states instead of
!= 'in-progress'.

- Change settlement check to t.status !== 'in-progress'
- Re-grab button by ID in applyCompletion() to avoid stale closure
- Fire first poll immediately (no 3s delay)
```

```
docs(readme): update installation instructions
```

## Your Task

1. **Analyze Changes**:
   - Run `git status` to see what files changed
   - Run `git diff --cached` to see staged changes
   - Run `git diff` to see unstaged changes (if any need staging)

2. **Determine Commit Scope**:
   - Identify the primary area of change
   - Check if changes are related (single purpose)
   - If too broad, suggest splitting into multiple commits

3. **Generate Message**:
   - Choose appropriate type and scope
   - Write clear, concise subject (≤50 chars)
   - Add body if changes need explanation (wrap at 72 chars)
   - Include footer for breaking changes or issue references

4. **Stage Files** (if needed):
   - If relevant files are unstaged, stage them with `git add <files>`
   - Never use `git add .` or `git add -A` to avoid accidentally staging unwanted files

5. **Create Commit**:
   - Use a HEREDOC for the message (proper formatting):
   ```bash
   git commit -m "$(cat <<'EOF'
   type(scope): subject line here

   Body paragraph explaining what and why, wrapped at 72 characters per
   line if it goes longer than that.
   EOF
   )"
   ```

6. **Verify**:
   - Run `git log -1 --pretty=format:"%B"` to show the commit message
   - Confirm the commit was created successfully

## Important Notes

- **Single Purpose**: Each commit should do ONE thing
- **Atomic**: Commit should be self-contained and not break the build
- **Descriptive**: Reader should understand the change without reading code
- **No WIP**: Avoid "work in progress" or "temp" commits
- **Test**: Ensure the code works before committing

## When to Suggest Splitting

If `git diff --cached` shows:
- Changes to multiple unrelated components
- Mix of feature + refactor + docs
- More than 500 lines changed (unless justified)

Then suggest: "These changes span multiple concerns. Split into separate commits?"

## Interactive Flow

1. **Pre-flight check** — if the project has a `justfile` with `ci-check`, run it first:
   ```bash
   just ci-check   # runs fmt-check + clippy -D warnings
   ```
   If it fails, fix the issues before committing. If no justfile, skip.
2. Show the git status and diff summary
3. Present the proposed commit message
4. Ask for confirmation or edits
5. Execute the commit
6. Display the final commit log entry
