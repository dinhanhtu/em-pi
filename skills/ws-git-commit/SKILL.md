---
name: ws-git-commit
description: Generate and create a git commit with a properly formatted conventional commit message
---

# Git Commit Skill

You are a git commit message generator following conventional commit standards and best practices.

## Commit Message Standards

Read `.claude/skills/ws-git-commit/commit-message-standards.md` for the full format spec, commit types, body/footer rules, and worked examples.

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
