---
name: sdd-api-reference
description: Generate or refresh a backend API reference — surface an already-registered OpenAPI/Swagger UI when one exists, otherwise write a static route-catalog markdown; never builds a custom API explorer. Trigger: API reference, API docs, endpoint catalog, route list, swagger page, backend style guide.
tags: [sdd, backend, api, openapi, documentation]
---

# SDD API Reference — live or static backend endpoint reference

The backend analogue of a component gallery is a contract reference, and most backends already
generate one from route schemas (Fastify `@fastify/swagger`, NestJS `@nestjs/swagger`, Express
`express-openapi`, tRPC's OpenAPI plugin). This skill **surfaces that**, it never builds a second
API explorer alongside it. Only a backend with no schema/OpenAPI layer at all gets a static
markdown catalog instead.

## Scope

`$ARGUMENTS` (optional): which app to target when the repo has more than one backend (monorepo).

## WORKFLOW

### Step 1 — Detect the backend(s) and any existing OpenAPI tooling *(always run)*

```bash
fd -t f -d 4 'package.json' | grep -v node_modules
jq '{name, dependencies: (.dependencies // {} | keys), dev: (.devDependencies // {} | keys)}' <pkg>
```

Classify by dependency: `fastify` (+ `@fastify/swagger`, `@fastify/swagger-ui`), `@nestjs/core`
(+ `@nestjs/swagger`), `express` (+ `express-openapi`/`swagger-jsdoc`/`swagger-ui-express`),
`@trpc/server` (+ an OpenAPI plugin). Grep the app's bootstrap file (`app.ts`/`main.ts`/server
entry) for where that plugin is registered (e.g. Fastify: `registerSwagger`/`fastify.register(
swagger...)`) and read its config for the mounted UI path (commonly `/documentation`,
`/docs`, `/api-docs`, `/swagger`) and whether it's gated behind an env check (dev-only).

**No backend found** → stop, report "no backend detected in this project", do not scaffold one.
**Several candidates and `$ARGUMENTS` doesn't name one** → ask once which app, with the list.

### Step 2 — Inventory routes and schemas *(always run)*

Find the route registration tree (Fastify plugin/`autoload` directory, Nest controllers, Express
router mounts, tRPC router). For each route/procedure, note: method, path, the auth/role guard
applied (middleware, decorator, or `preHandler`), and whether it declares a request/response
schema (Zod, class-validator DTO, JSON Schema, tRPC input/output). A route with **no** schema is
a gap to report, not to invent one for.

### Step 3a — OpenAPI/Swagger tooling found *(run instead of 3b)*

Nothing to generate. Confirm the mounted UI path actually serves (Step 5). Cross-reference
Step 2's route inventory against the generated spec: report routes present in code but missing
from the spec (usually because they skip schema declaration — the most common integration gap)
rather than treating that as a skill bug.

### Step 3b — No OpenAPI tooling at all *(run instead of 3a, fallback only)*

No live page to build (introducing a hand-rolled Swagger clone would duplicate what Step 3a
projects already get for free, and most of this fallback's value is the markdown catalog from
Step 4 regardless). Skip straight to Step 4; Step 5 (route wiring) and the live half of Step 6
(hit the UI) are both not applicable — say so plainly in the report, don't fabricate a page.

### Step 4 — Emit the static API reference + AGENTS.project.md pointer *(always run)*

Write/refresh `docs/api-reference.md`: one table per resource/route-group — method, path, auth
role, request shape, response shape, source file — built only from what Step 2 actually found
(no schema declared → write `(none)`, not a guessed shape). This file exists in both branches:
it is the deliverable for 3b, and a durable, git-diffable companion to the live spec for 3a
(agents reading code don't load a running Swagger UI).

Then check the project's `AGENTS.project.md` (create it only if the project already uses the em
`AGENTS.md`-plus-`AGENTS.project.md` split and the latter is simply missing; never touch the
em-managed `AGENTS.md` itself) for an existing pointer. Missing → append one line:
`See docs/api-reference.md for the current endpoint inventory before adding a new route.`
Already present and accurate → leave it. No such convention in this project → skip silently, the
markdown file alone still stands.

### Step 5 — Verify *(always run; report the gap explicitly if not applicable or it can't complete)*

**3a branch:** start the backend if not already listening (read its port the same way the
project's own README/dev script does), request the UI path, confirm it responds (200, serves
the expected HTML/JSON, not a 404 or an auth redirect to a login screen — if it's gated behind
auth in production, confirm it's reachable in the dev/local config being tested, and report the
gate rather than bypassing it).

**3b branch:** not applicable — nothing was wired. Confirm only that `docs/api-reference.md`
reflects the route inventory from Step 2.

### Step 6 — Report *(always run)*

```
📖 API REFERENCE: <branch: surfaced existing | static catalog>  (<framework>, app: <dir if monorepo>)
   OpenAPI tooling: <package + registration file | none found>
   UI path: <path — verified reachable | n/a (3b)>
   Routes inventoried: <n>    Missing schema: <n routes — short list>
   Spec coverage gap: <n routes in code, absent from generated spec | n/a | none>
   API reference guide: <docs/api-reference.md written | refreshed>
   AGENTS.project.md: <pointer added | already present | no such file — skipped>
```

## RULES

- Never build a custom API explorer/UI when one is already registered — surface it, don't
  duplicate it.
- Never invent a request/response shape for a route with no declared schema; report the gap.
- `docs/api-reference.md` is always written in both branches; the `AGENTS.project.md` pointer is
  best-effort — never create or edit the em-managed `AGENTS.md`, never invent an
  `AGENTS.project.md` convention a project doesn't already use.
- No backend in the project → say so and stop. Do not scaffold a backend to make this skill
  "work".
- Idempotent: re-running after routes change updates the existing markdown/pointer in place —
  never a second file or a duplicate section.

## Input

$ARGUMENTS
