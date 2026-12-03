---
artifact: plan
feature: 004-mobile-ui-react
feat_code: UIX
status: draft
spec_version: 1
created: 2026-12-03
updated: 2026-12-03
pipeline_version: 1.0.10
model: anthropic/claude-sonnet-5-5
---
# Implementation Plan: Mobile dashboard UI rewrite (React)

**Branch**: `main` (em-pi) | **Date**: 2026-12-03 | **Spec**: `specs/004-mobile-ui-react/spec.md`

## Summary

Replace the vanilla `mobile/public` page with a Vite + React + TypeScript SPA in `mobile/web/`, built to `mobile/web/dist` and served by the existing Bun server. Add `status`, `lastPrompt` and coloured screens to the API.

## Technical Context

**Language/Version**: TypeScript, React 19, Vite. **Primary Dependencies**: react, react-dom (runtime); vite, @vitejs/plugin-react (dev). Justification: the user approved React; components, state and the list/sort/filter logic are clearer than hand-written DOM code. **Storage**: localStorage for theme. **Testing**: `bun test` for pure logic (status inference, ANSI parser, sorting, filtering); browser check at 390x844. **Constraints**: files at most 200 lines; no router or state library; service worker and manifest unchanged in behaviour.

## Design decisions

| Decision | Choice | Why |
|---|---|---|
| Framework | Vite + React SPA, not Next.js | No SSR needed; one server (Bun) keeps auth, push and API in one place. |
| Routing | Hash routes (`#/pane/%12`) plus the `?pane=` deep link read once at start | Back button works; no router dependency. |
| Data | `usePoll(url, ms)` hook with last-good data kept on error | Matches current polling; simple. |
| ANSI | Own SGR parser (about 70 lines) | Colours only; avoids a dependency and never emits raw HTML. |
| Status | `status.ts` pure function over the last 14 lines and the busy flag | Testable heuristic. |
| Last prompt | Newest user entry of the pane's omp session, cached 20 s per pane | Avoids reading the file on every poll. |
| Theme | CSS variables, `prefers-color-scheme` + `data-theme` override | No JS needed for the default. |

## Project Structure

```text
mobile/web/            index.html, vite.config.ts, tsconfig.json
mobile/web/public/     sw.js, manifest.json, icon.svg
mobile/web/src/        main.tsx App.tsx api.ts types.ts theme.css router.ts hooks.ts ansi.ts sort.ts
mobile/web/src/views/  PaneList PaneView Sessions Transcript Tasks
mobile/web/src/ui/     BottomNav QuickKeys Composer PushButton Chip
mobile/status.ts       status inference (server)
mobile/tests/          status, ansi, sort tests
```

Data model: none.

Contracts: see contracts

## Reuse Table

| Existing element | Reused for |
|---|---|
| `/api/*` routes and token cookie | Unchanged backend contract |
| `mobile/public/sw.js` logic | Push and notification click handling, moved to `web/public` |
| `mobile/pane-session.ts` `sessionForPane` | Last prompt lookup |
