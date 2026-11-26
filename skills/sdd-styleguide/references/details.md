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
