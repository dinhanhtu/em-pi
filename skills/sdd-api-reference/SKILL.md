---
name: sdd-api-reference
description: Generate or refresh a backend API reference — surface an already-registered OpenAPI/Swagger UI when one exists, otherwise write a static route-catalog markdown; never builds a custom API explorer. Trigger: API reference, API docs, endpoint catalog, route list, swagger page, backend style guide.
tags: [sdd, backend, api, openapi, documentation]
---

# SDD API Reference — live or static backend endpoint reference

Most backends already generate a contract reference from route schemas (Fastify `@fastify/swagger`,
NestJS `@nestjs/swagger`, Express `swagger-ui-express`, tRPC's OpenAPI plugin). This skill **surfaces
that**; it never builds a second API explorer. A backend with no OpenAPI layer gets the static
markdown catalog only.

## Run

```bash
em api-reference            # the only backend in the project
em api-reference apps/api   # monorepo: name the app
```

Supports Fastify/Express/Hono/Koa (`app.get('/x', …)`, `app.route({…})`), NestJS controllers and
tRPC routers, in JS/TS. Several backends and no directory given: the command lists them and stops.
No backend dependency: it says so, writes nothing, and you stop — do not scaffold one.

It writes `docs/api-reference.md` (identical input gives identical bytes) with one table per resource:
method, path, auth guards, request shape, response shape, `file:line`. It records only what the source
declares: no schema means `(none)`, never a guessed shape. It adds
`See docs/api-reference.md for the current endpoint inventory before adding a new route.` to an
existing `AGENTS.project.md` (never creates it, never touches `AGENTS.md`).

It prints: framework and app directory, the OpenAPI packages found, the docs UI mount path and
file:line (with the environment check it sits under, if any), routes inventoried, and routes with
no declared schema.

## What the command does not do

- **Verify the live UI.** If it reports a UI path, start the backend (port from the project's README or
  dev script), request that path, and confirm a 200 with the expected HTML/JSON — not a 404 or a login
  redirect. If it is gated by an environment check, test with the dev config and report the gate; never
  bypass it. Skip this when no OpenAPI tooling was found.
- **Compare routes with the generated spec.** With OpenAPI tooling, a route that declares no schema is
  usually absent from the spec; the command's "missing schema" list is that gap. Confirm against the
  running spec if it matters, and report it as a finding, not a skill bug.
- **Resolve plugin prefixes.** Paths are as written in each route call; when the command notes
  `register(…, { prefix })` calls, say so to the reader.
- **See auth done inside handlers.** Guards shown are the route's `preHandler`/`onRequest`/middleware/
  decorators; a role check written in the handler body will not appear.

## Report

```
📖 API REFERENCE: <surfaced existing | static catalog>  (<framework>, app: <dir>)
   OpenAPI tooling: <packages | none found>
   UI path: <path — verified reachable | not verified | n/a>
   Routes inventoried: <n>    Missing schema: <n — short list>
   API reference guide: docs/api-reference.md <written | refreshed>
   AGENTS.project.md: <pointer added | already present | no such file — skipped>
```

## Rules

- Never build a custom API explorer when one is already registered.
- Never invent a request/response shape for a route with no declared schema; report the gap.
- Never create or edit the em-managed `AGENTS.md`, or invent an `AGENTS.project.md` convention.
- Idempotent: re-running updates `docs/api-reference.md` and the pointer in place.

## Input

$ARGUMENTS
