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
