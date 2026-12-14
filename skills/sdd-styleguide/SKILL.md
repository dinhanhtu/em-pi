---
name: sdd-styleguide
description: Generate or refresh a live /styleguide page for a project's frontend, rendered from its own design tokens and shared components — not a separate mockup, no sidebar/nav entry, direct-URL only — and emit a DESIGN.md design-system file agents read to build matching UI. Trigger: style guide, component gallery, design system page, show all components, color tokens page, design md, DESIGN.md.
tags: [sdd, frontend, design-system, components, style-guide]
---

# SDD Style Guide — live component/token reference page

Produces a Bootstrap/Radix-style "see every component" page that imports and renders the
project's **real, already-shipped** UI primitives and tokens — never a second, hand-drawn copy
that drifts from the app — plus a `DESIGN.md` so coding agents can build UI matching the system
without running the app (the AGENTS.md/DESIGN.md pairing popularized by
github.com/VoltAgent/awesome-design-md). If the project has a `.fig` file, it's a cross-check against the
code's tokens, never the source: most Figma files have no curated design-system frame, only
per-screen components, and that's expected.

## Scope

`$ARGUMENTS` (optional): a route path (default `/styleguide`), and/or which app to target when
the repo has more than one frontend (monorepo, e.g. `cms`, `web`, `admin`).

## WORKFLOW

### Step 1 — Detect the frontend(s) *(always run)*

```bash
fd -t f -d 4 'package.json' | grep -v node_modules
# for each candidate:
jq '{name, scripts, dependencies: (.dependencies // {} | keys), dev: (.devDependencies // {} | keys)}' <pkg>
```

Classify by dependency: `react` (+ `react-router-dom` / `next`), `vue` (+ `vue-router` / `nuxt`),
`@angular/core`, `svelte` (+ `@sveltejs/kit`). Note the app's root directory and its router entry
file (React: wherever `<Routes>`/`<Route>` or Next `app/`/`pages/` live; Vue: the router config
file; Angular: the routing module; SvelteKit: `src/routes/`).

**No frontend found** → stop, report "no frontend detected in this project", do not scaffold one.
**Several candidates and `$ARGUMENTS` doesn't name one** → ask once which app, with the list.

### Step 2 — Inventory the project's own design system *(always run)*

Find, in this priority order — first real match wins, never mix two:

1. A components barrel export (`components/ui/index.ts(x)`, `src/ui/index.ts`, similar). Read it,
   then read every file it re-exports.
2. No barrel → list the shared/common component directory directly (`src/components`,
   `src/shared`, `src/ui`) and read the files most likely to be primitives by name (Button,
   Input, Badge, Modal, Table, Tabs, Card, Select, Checkbox, Alert/Notice).
3. A tokens/theme source: a dedicated `tokens.ts`/`theme.ts` file, a Tailwind config
   (`tailwind.config.*`), or a CSS file with `:root { --* }` custom properties. This is the only
   source for colors/typography/spacing/shadows — never author new hex values for the page.

Read `references/details.md` §1 for the per-component inventory instructions (what to note per component, how to find a real call site for realistic prop values).

### Step 3 — Cross-check against Figma *(skip if the repo has no `.fig` file)*

```bash
fd -e fig . docs 2>/dev/null
```

If one exists, search it for a curated tokens/foundations/style-guide frame (figlens `find` for
"design tokens" / "foundations" / "style guide" / "components"). Most Figma files have **no**
such page — only scattered per-screen component defs — which is a normal result, not a gap to
fill. If a dedicated frame is found, diff its colors/type against Step 2's token source and
report mismatches; do not silently prefer the Figma value over the shipped code.

### Step 4 — Generate the page *(always run)*

Write one new page file, in the framework's existing file-organization convention (same
directory and import style as a comparable simple page already in the app — don't introduce a
new pattern). Content, in this order:

1. **Tokens** — every token from Step 2.3: colors as rendered swatches (hex label under each),
   typography as rendered text at each real weight/size pairing the app actually uses, any
   spacing/radius/shadow tokens as rendered samples.
2. **Components** — every primitive from Step 2.1/2.2, imported and rendered for real (not
   described in prose), covering its documented variants: map over a TS union prop
   (`variant: 'primary' | 'default'`) rather than showing one instance; use the real props/text
   copied in Step 2, not Lorem Ipsum.

Reuse whatever section/tab primitive the project already has to organize Tokens vs Components
(it's dogfooding the system being documented). If the project has no such primitive, plain
headings are fine — do not add a new tabs/section component just for this page.

### Step 5 — Wire the route — no nav entry *(always run)*

Add exactly one route at the resolved path (default `/styleguide`) in the app's existing router
entry point, following the same registration pattern as its other routes (same auth/role guard
wrapper if the app has one; reuse the least-privileged "admin"/"internal-only" role already
gating a comparable internal page — an audit log, webhook log, or similar ops page is the usual
precedent. No such page/role system exists → leave the route open and say so in the report).

**Never add it to a sidebar, navbar, tab bar, or any other component that enumerates routes for
users.** If the scan in Step 1 turned up such a component, leave it untouched — this page is
reachable only by typing the URL.

### Step 6 — Build / typecheck *(always run)*

Read `package.json` `scripts` and run whatever the project already uses to typecheck/build
(don't guess a raw `tsc`/`vite build` invocation if a wrapper script exists). Fix any error the
new page introduces before continuing.

### Step 7 — Verify in a real browser *(always run; report the gap explicitly if it can't complete)*

Start the dev server if one isn't already listening (read its port from `package.json`/vite config/README). Load the route. Read `references/details.md` §2 if the app requires auth — there is a strict no-backdoor rule.

Screenshot the Tokens view and the Components view. Confirm: no console errors, and at least one real app component actually rendered.

### Step 8 — Emit a static components guide + DESIGN.md + pointers *(always run)*

Write/refresh `docs/components-guide.md`, write/refresh `DESIGN.md` (the agent-readable design system, in the awesome-design-md / Stitch format), and add `AGENTS.project.md` pointers if the project uses that convention. Read `references/details.md` §3 for the components-guide table format, the pointer text, and all edge cases, and §4 for the exact DESIGN.md shape and its generation rules.

### Step 9 — Report *(always run)*

```
🎨 STYLE GUIDE: <route path>  (<framework>, app: <dir if monorepo>)
   Tokens source: <file>                         Components found: <n> — <short list>
   Figma cross-check: <matched | n mismatches | no .fig file | no design-system frame found>
   Route wired in: <router file>   Auth gate: <role reused | none — reported>
   Nav entry: none (by design)
   Components guide: <docs/components-guide.md written | refreshed>
   DESIGN.md: <path written | refreshed — Do's and Don'ts section preserved>
   AGENTS.project.md: <pointer added | already present | no such file — skipped>
   Build: <pass | fail: reason>    Visual check: <pass | gap: reason>
```

## RULES

- Code is the source of truth for what ships. Figma, when present, is a cross-check only — a
  missing design-system frame in Figma is expected, not a failure to report as a gap.
- Never introduce a second component library or styling approach alongside the project's
  existing one. Render its real components with their real styles.
- Never fabricate a component, prop, or token value. Everything shown must trace to a real file
  and, where possible, a real call site already in the app.
- Never edit a sidebar/nav/menu component for this page, under any circumstance.
- Default path `/styleguide`; honor an explicit path passed in `$ARGUMENTS`.
- Idempotent: re-running after the component folder changes updates the existing page and route
  in place — never a second route or a duplicate page file.
- No frontend in the project → say so and stop. Do not scaffold a frontend to make this skill
  "work".
- `docs/components-guide.md` and `DESIGN.md` are always written; the `AGENTS.project.md` pointer is
  best-effort — never create or edit the em-managed `AGENTS.md`, and never invent an
  `AGENTS.project.md` convention a project doesn't already use.
- Every DESIGN.md value traces to the Step 2 inventory — no invented hex, font, or state. The
  hand-maintained `## Do's and Don'ts` section survives a refresh verbatim.

## Input

$ARGUMENTS
