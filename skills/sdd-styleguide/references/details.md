# sdd-styleguide — Extended Details

## §1 — Per-component inventory instructions (Step 2)

For every discovered component: note its file path, exported name(s), prop types (read the TS
`interface`/`type`, or PropTypes), and **one real call site** (`grep` one usage already in the
app) to copy realistic prop values and copy text from — don't invent placeholder strings when the
app already has a believable example on screen somewhere.

## §2 — Step 7 auth-bypass rule

If the app requires an authenticated session to render any page:
- Reuse the project's **own** existing e2e/test auth-bypass pattern if one is already documented
  (an existing Playwright/Cypress setup with a cookie- or token-based test login). Never invent a
  new backdoor into production auth.
- No such precedent exists → try direct navigation; if it redirects to a login screen, stop and
  report that visual verification needs a real logged-in session, rather than fabricating a
  workaround.

## §3 — Step 8 exact format and edge cases

The live page proves things render; it is not context an agent reading code ever sees. Alongside
it, write/refresh `docs/components-guide.md`: one table of every token from Step 2.3 (name,
value) and one table of every component from Step 2.1/2.2 (name, file path, variants). Same
inventory as the page, as plain markdown — never prose restating it, never new values.

Then check the project's `AGENTS.project.md` (create it only if the project already uses the
em `AGENTS.md`-plus-`AGENTS.project.md` split and the latter is simply missing; never touch the
em-managed `AGENTS.md` itself) for an existing pointer to this file. Missing → append one line
under its component/reuse-convention section (or a new short section if none exists):
`See docs/components-guide.md for the full inventory before adding a new UI primitive.` Already
present and accurate → leave it. No `AGENTS.project.md` convention in this project at all → skip
this half silently, the markdown file alone still stands.

## §4 — Step 8 DESIGN.md format and generation rules

Purpose: AGENTS.md tells a coding agent how to build; DESIGN.md tells it how the product must look
and feel. Plain markdown + YAML frontmatter, the awesome-design-md (Stitch) format — any agent or
Google Stitch reads it with no schema or tooling.

Location: `DESIGN.md` at the targeted app's root (repo root for a single-frontend project;
`mobile/DESIGN.md` when the app is a monorepo subfolder). Nearest-file: agents read the DESIGN.md
beside the code they change.

File shape:

```markdown
---
version: alpha
name: <app>-design
description: <one-line style fingerprint, e.g. "Warm ivory paper, single accent, hairline rows, pill actions">
colors:
  primary: "#cc785c"   # canvas, surface, ink, body, muted, hairline, on-primary, success, warning, error …
typography:
  display-lg: { fontFamily: "…", fontSize: 28px, fontWeight: 600, lineHeight: 1.2, letterSpacing: -0.3px }
rounded: { … }
spacing: { … }
shadow: { … }
components:
  button-primary: { background: primary, color: on-primary, radius: pill, states: { hover: …, disabled: … } }
---

## Visual Theme & Atmosphere   <!-- 3-6 lines: mood, density, what makes it recognizably this app -->
## Colors                      <!-- table: role | hex | source token | where it is used -->
## Typography                  <!-- hierarchy table + 2-3 principles the code actually follows -->
## Layout                      <!-- spacing scale, grid/container, whitespace seen in real pages -->
## Elevation & Depth           <!-- real shadow tokens; none → say "the system is flat" -->
## Shapes                      <!-- radius scale; note where square is deliberate -->
## Components                  <!-- per primitive: the variants + states that exist in code -->
## Do's and Don'ts             <!-- hand-maintained guardrails, seeded once (rules below) -->
## Responsive Behavior         <!-- real breakpoints, touch-target minimums -->
## Agent Prompt Guide           <!-- quick color reference + 2-3 copy-paste prompts -->
```

Rules:

- Every value comes from the Step 2 inventory — never a hex, font, size, or state that is not in
  the code. A section with no data (no shadow tokens) gets one honest line ("the system is flat —
  no elevation") instead of invented content.
- Colors get semantic role names (canvas, surface, ink, body, muted, hairline, primary,
  on-primary, success/warning/error) mapped from the project's real token names, and each row
  keeps the source token name so generated UI uses the project's variables, not literals.
- `description` is a style fingerprint derived from the measured palette and type, not marketing
  copy.
- Component states: only the ones present in CSS or variant unions (hover, active, disabled,
  focus). No state in code → no state in the file.
- Dark mode: if the project ships a second token set, add a `colors-dark:` frontmatter block and
  one line in Visual Theme; do not duplicate the body.
- `## Do's and Don'ts` is the one hand-maintained section. First write seeds it from the project's
  own rules (`em design-check` mechanical checks, code-quality rules, conventions visible in the
  code — e.g. "never hardcode hex; use the token", "one accent per screen"). On refresh, keep
  this section verbatim and regenerate everything else.
- Keep the file under ~300 lines: it is agent context, not a catalog — the full inventory lives
  in `docs/components-guide.md`; link to it instead of repeating it.
- Pointer: next to the components-guide line from §3, add or keep one line in
  `AGENTS.project.md`: `Before building or changing UI, read DESIGN.md.`
