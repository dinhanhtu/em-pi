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

Read `.claude/skills/sdd-sketch-to-spec/implementation.md` for the TypeScript execution implementation (Gemini Vision API call, BA agent prompt, spec write).

## Requirements

- **GEMINI_API_KEY** environment variable set
- **Image quality**: Clear photo, good lighting, legible text
- **Constitution**: Optional `.em-sdd/docs/constitution.md`
- **Template**: Optional `em template spec`

## Tips, Output Structure & Integration

Read `.claude/skills/sdd-sketch-to-spec/tips-and-output.md` for: sketch photo tips, output spec template, error handling reference, War Room UI alternative, and integration notes.
