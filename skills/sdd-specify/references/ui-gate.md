## UI/Visual Gate

**How to detect UI intent:**
- Feature name or description contains any of: ui, ux, frontend, front-end, screen, page, view,
  component, layout, table, chart, modal, panel, form, widget, dashboard, design, figma, wireframe
- Or files matching `*.html`, `*.figma`, `wireframe*`, `mockup*` exist in the feature directory
  or in `docs/backlog/` or `docs/input/`

**If this is NOT a UI feature:** skip to Step 1 immediately. No visual gate needed.

**If this IS a UI feature — check for a design reference:**

```bash
ls specs/{feature-slug}/design-reference.md 2>/dev/null \
  || ls specs/{feature-slug}/wireframe* 2>/dev/null \
  || ls specs/{feature-slug}/*.html 2>/dev/null \
  || ls docs/backlog/*.html 2>/dev/null \
  || ls docs/input/*.html 2>/dev/null
```

**Path A — design reference EXISTS** (`design-reference.md` or html/wireframe found):
- Read it fully: `cat specs/{feature-slug}/design-reference.md` (or the HTML prototype in `docs/input/`)
- When writing the spec (Step 2), add a **Visual Requirements** section after Edge Cases — read `visual-requirements-template.md` for the full template (field-order extraction procedure, component specs, responsive behavior, visual ACs).

  Add at least **one visual AC per component**, **one field-order AC per form/modal**, and **one responsive AC per layout area** named in the design reference. All three are required for the spec to pass the `sdd-validate` gate.

**Path B — no design reference found:**
- **STOP. Do NOT write the spec.**
- Report to the user:

  ```
  ⛔ UI FEATURE REQUIRES A DESIGN REFERENCE

  This feature involves UI but no design reference was found at:
    specs/{slug}/design-reference.md

  Visual requirements must be captured before spec authoring, otherwise
  the spec will be functionally complete but visually unspecified — the
  UI will be implemented by guesswork and diverge from the intended design.

  Next step:
    /sdd-sketch-to-spec {slug}

  Point it at your wireframe / Figma / HTML mockup to generate
  `design-reference.md`, then re-run:
    /sdd-specify {slug}
  ```

- Do not proceed until the user provides a design source or explicitly overrides with
  `--no-design` (in which case, add a prominent warning in the spec's Assumptions section:
  "⚠️ No design reference — visual implementation will require designer review").
