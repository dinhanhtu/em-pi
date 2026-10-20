## Tips

### Taking Good Sketch Photos

1. **Lighting**: Bright, even lighting (avoid shadows)
2. **Angle**: Direct overhead or straight-on view
3. **Resolution**: 1200-1920px width (balance quality vs. API limits)
4. **Focus**: Ensure text labels are sharp and readable
5. **Contrast**: Use dark pen/marker on white background

### Sketch Best Practices

1. **Label Everything**: Name screens, buttons, data fields
2. **Show Flows**: Use arrows to indicate navigation/interactions
3. **Annotate Logic**: Write validation rules, calculations
4. **Mark Priority**: Star or number must-have features
5. **Include Legend**: Explain symbols or abbreviations

### When Vision Fails

If vision analysis is sparse or incorrect:

1. **Retry with better photo**: More light, higher resolution
2. **Simplify sketch**: Remove clutter, focus on key elements
3. **Add more labels**: Vision AI needs text cues
4. **Use War Room UI**: "Analyze Sketch" preview mode to check quality first

## Output Structure

Generated spec follows SDD template:

```markdown
# Feature: <extracted-from-sketch>

## Overview
[High-level description]

## User Stories

**P1 (Must-Have)**
- As a [role], I want to [action] so that [benefit]

**P2 (Should-Have)**
...

**P3 (Nice-to-Have)**
...

## Acceptance Scenarios

**US1: [Story Title]**
Given [context]
When [action]
Then [outcome]

## Functional Requirements

1. System MUST [requirement]
2. System SHOULD [requirement]
3. System MAY [requirement]

## Edge Cases

- **Scenario**: [description] → **Expected**: [behavior]

## Success Criteria

- [Measurable outcome metric]

## Needs Clarification

1. [Ambiguous element from sketch]
2. [Missing information]
```

## Error Handling

### Missing API Key

```
Error: GEMINI_API_KEY not set
Get free key: https://aistudio.google.com/app/apikey
Set: export GEMINI_API_KEY=your-key
```

### Image Not Found

```
Error: Image not found: /path/to/image.jpg
Check:
- Path is correct (relative or absolute)
- File exists and readable
- Supported format (PNG, JPG, JPEG, WebP)
```

### Vision Analysis Failed

```
Error: Vision analysis failed
Possible causes:
- Image quality too low
- Image too large (>10MB)
- API quota exceeded
- Network issue

Try:
- Resize image to 1920px max width
- Improve lighting/clarity
- Check API quota at console.cloud.google.com
```

## Related Commands

- `/sdd-plan` — Generate implementation plan from spec
- `/sdd-tasks` — Break plan into task checklist
- `/sdd-implement` — Execute tasks with AI assistance
- `/sdd-document` — Update documentation after implementation

## Alternative: War Room UI

For interactive refinement, use War Room instead:

1. Navigate to War Room view
2. Click "Upload Sketch"
3. Select image file
4. Click "Analyze Sketch" (preview mode)
5. Review analysis
6. Click "Generate Spec from Sketch"
7. Refine through conversation with BA agent

War Room allows you to:
- Preview vision analysis before generating spec
- Ask BA clarifying questions
- Iteratively refine the specification
- Manually correct misinterpretations

## Integration

The generated spec:
- **Indexed into RAG**: Automatically searchable via `search_project`
- **Feeds SDD Pipeline**: Can advance to Plan → Tasks → Implement phases
- **Versioned**: Saved in specs/ directory (recommended to commit)
- **Referenced**: War Room and implement tools can reference it
