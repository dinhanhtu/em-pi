## §1

```markdown
# UI/UX Review: [URL]
**Viewport:** [desktop/tablet/mobile] | **Date:** [timestamp]

## Critical Issues
- [ ] **[Component]**: [Description] — [Impact]

## Medium Priority
- [ ] **[Component]**: [Description] — [Recommendation]

## Minor Improvements
- [ ] **[Component]**: [Description] — [Suggestion]

## Strengths
- ✅ [What works well]

## Summary
[2-3 sentence overall assessment with actionable next step]
```

## §2

**Input:** `/ui-review http://localhost:3300/taskboard --viewport desktop`

**Output:**
```markdown
# UI/UX Review: Task Board
**Viewport:** desktop (1920x1080) | **Date:** 2026-05-29

## Critical Issues
- [ ] **Table overflow**: Task descriptions truncate without visible tooltip indicator — Users can't read full task names

## Medium Priority
- [ ] **Action buttons**: RUN button appears only on hover — Not discoverable on touch devices
- [ ] **Color contrast**: Phase text (#687066 on #f8f9fa) is 3.2:1, needs 4.5:1 for WCAG AA

## Minor Improvements
- [ ] **Spacing**: Notes collapse/expand icon too small (8px) — Increase to 12px for better tap target

## Strengths
- ✅ Consistent Radix color tokens throughout
- ✅ Clear status badges with good contrast
- ✅ Logical information hierarchy

## Summary
Layout is functional but has accessibility gaps. Prioritize fixing color contrast and adding truncation indicators. Consider making action buttons always visible on mobile viewports.
```
