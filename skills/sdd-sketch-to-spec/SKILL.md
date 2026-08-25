---
name: sdd-sketch-to-spec
description: Convert UI sketch or wireframe into SDD specification
tags: [sdd, vision, sketch, spec]
---

# /sdd-sketch-to-spec

Convert a UI sketch or wireframe photo into a professional functional specification.

## Usage

```bash
/sdd-sketch-to-spec <image-path>
```

## Parameters

- `<image-path>`: Path to sketch image (PNG, JPG, JPEG, WebP)

## What It Does

1. **Vision Analysis**: Uses Gemini Vision API to extract:
   - UI elements (screens, forms, buttons, navigation)
   - User flows (sequences, interactions, triggers)
   - Data entities (models, relationships)
   - Business logic (validations, rules, conditions)
   - Suggested user stories with Given/When/Then scenarios

2. **Spec Generation**: Feeds vision analysis into BA agent to create structured specification following SDD template

3. **Artifact Saving**: Saves to `specs/{feature-slug}/spec.md`

## Example

```bash
/sdd-sketch-to-spec docs/input/dashboard-wireframe.jpg
```

## Implementation

When this command is invoked:

```typescript
// 1. Validate image path
const imagePath = args[0];
if (!imagePath) {
    return 'Usage: /sdd-sketch-to-spec <image-path>';
}

const fullPath = path.resolve(imagePath);
if (!fs.existsSync(fullPath)) {
    return `Image not found: ${fullPath}`;
}

// 2. Read and encode image
const imageBuffer = fs.readFileSync(fullPath);
const base64Image = imageBuffer.toString('base64');
const mimeType = imagePath.endsWith('.png') ? 'image/png' : 'image/jpeg';

// 3. Load vision analysis prompt
const visionPrompt = fs.readFileSync(
    path.join(process.cwd(), 'prompts', 'vision-sketch-analyzer.txt'),
    'utf8'
);

// 4. Call Gemini Vision API
const visionResponse = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{
                parts: [
                    { text: visionPrompt },
                    { inline_data: { mime_type: mimeType, data: base64Image } }
                ]
            }]
        })
    }
);

const visionData = await visionResponse.json();
const visionAnalysis = visionData.candidates[0].content.parts[0].text;

// 5. Load context
const constitution = fs.readFileSync(
    path.join(process.cwd(), '.em-sdd', 'docs', 'constitution.md'),
    'utf8'
);
const baPrompt = fs.readFileSync(
    path.join(process.cwd(), 'prompts', 'ba.txt'),
    'utf8'
);
const template = fs.readFileSync(
    execSync('em template spec'),  // embedded-first resolution
    'utf8'
);

// 6. Generate spec via BA agent
const systemMessage = `${baPrompt}

## VISION ANALYSIS FROM SKETCH

${visionAnalysis}

---

INSTRUCTIONS:
- Use vision analysis as primary source
- Prioritize user stories (P1/P2/P3)
- Convert to Given/When/Then format
- Mark ambiguities in [NEEDS CLARIFICATION]
- Follow spec template structure
- Focus on WHAT, not HOW

CONSTITUTION:
${constitution}

TEMPLATE:
${template}
`;

const spec = await callAI([
    { role: 'system', content: systemMessage },
    { role: 'user', content: 'Generate complete functional specification from this sketch.' }
]);

// 7. Extract feature slug and save
const slugMatch = spec.match(/# Feature: (.+)/);
const featureSlug = slugMatch
    ? slugMatch[1].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    : `sketch-${Date.now()}`;

const specsDir = path.join(process.cwd(), 'specs', featureSlug);
fs.mkdirSync(specsDir, { recursive: true });
fs.writeFileSync(path.join(specsDir, 'spec.md'), spec);

return `✅ Specification generated

📄 Saved: specs/${featureSlug}/spec.md

Next:
1. Review spec for accuracy
2. Address [NEEDS CLARIFICATION] items
3. Run /sdd-plan for implementation plan
`;
```

## Requirements

- **GEMINI_API_KEY** environment variable set
- **Image quality**: Clear photo, good lighting, legible text
- **Constitution**: Optional `.em-sdd/docs/constitution.md`
- **Template**: Optional `em template spec`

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
