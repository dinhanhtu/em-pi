---
name: ws-review
description: Review staged or recent changes for issues, style, and improvements
---

Here is the current diff (staged + unstaged):
!`git diff HEAD`

Recent commit history for context:
!`git log --oneline -8`

Review these changes as a thorough code reviewer. Focus on:

1. **Correctness** — bugs, edge cases, off-by-one errors
2. **Security** — secrets, injection, unsafe operations
3. **Style** — consistency with surrounding code patterns
4. **Test coverage** — missing test cases for changed logic
5. **Scope creep** — changes outside the stated task

Format your response as a prioritized list: **must-fix**, **should-fix**, **nit**.

If everything looks good, say so explicitly.
