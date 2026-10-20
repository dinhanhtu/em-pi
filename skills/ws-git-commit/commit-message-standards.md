# Commit Message Standards

## Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

## Rules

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

## Examples of Good Commits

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
