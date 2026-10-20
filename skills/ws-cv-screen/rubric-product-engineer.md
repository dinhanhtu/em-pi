# Rubric: Product Engineer (Go microservices, AI-first)

Source: `JD_Full_Stack Engineer.pdf` (title "Product Engineer"). Quotes are the JD's words. Weights: gate = must
pass, core = 3, supporting = 2, nice = 1. Verdict scale and evidence rules are in `SKILL.md`.

## Gates (a `not evidenced` gate blocks `advance`; it becomes `probe` unless one question cannot settle it)

| id | JD requirement | Strong evidence | Red flag |
|---|---|---|---|
| G-1 | "5-7 years building and operating production backend services", can walk through a system they designed | dated roles on backend services, on-call/operate language, a system described with reasons and a "what I'd change" | years of "development" with no operating, only maintenance, or only frontend |
| G-2 | "Personally designed (not just worked in) a microservices architecture in production" | drew the boundaries, picked sync vs async, owned data/failure isolation, states trade-offs and regrets | "worked on a microservices platform"; passive voice; no mention of boundaries or data ownership |
| G-3 | "Hands-on, production Go ... at least 4-6 months of recent, active use (within the last 12 months)" | a dated role in the last 12 months where Go services shipped to production | Go only in side projects, courses, or more than 12 months ago; skills-list only |
| G-4 | "Strong working experience with community (open-source) Kubernetes ... deployments, services, config/secrets, health probes, resource limits ... confident with Docker" | names the objects used (Deployments, probes, requests/limits, Secrets) and an incident or decision | "Kubernetes" only as a managed-platform buzzword, or only "deployed via a pipeline someone else wrote" |
| G-5 | "Deep, demonstrable command of ... OOP, SOLID, Clean Architecture, and design patterns" ("the non-negotiable core") | designs described with layering/ports, a refactor justified by a principle, a rejected abstraction | principles listed as keywords only; pattern names without the force that justified them |

## Core (weight 3)

| id | JD requirement | Strong evidence | Red flag |
|---|---|---|---|
| C-1 | SOLID and design critique: "critique a design and explain what breaks at scale" | concrete refactor or review story with the principle and the failure mode | cannot name a failure mode |
| C-2 | AI-first way of working: "real production experience with Claude Code, Cursor, Copilot ... spec/context engineering, agent skills or custom commands, disciplined self-review" | named tool + workflow (specs, reusable skills, guardrails, review gates), team-level leverage | "uses Copilot for autocomplete"; no review discipline |
| C-3 | Automation testing discipline: tests first/alongside, pyramid, doubles without mocking away the thing under test, "coverage as a floor" | test strategy per layer, contract tests, regression test for a bug, mutation or fail-before habit | coverage percentage as the headline; only unit tests with mocks |
| C-4 | Ownership of outcomes ("accountable for outcomes, not output") | metrics, rollbacks of own work, post-release monitoring, postmortems | task lists and ticket counts as the achievement |

## Supporting (weight 2)

| id | JD requirement | Strong evidence | Red flag |
|---|---|---|---|
| S-1 | RESTful API design: resource modelling, versioning, idempotency, pagination, error contracts, authn/authz | named decisions (idempotency keys, cursor pagination, error shape, object-level auth) | "built REST APIs" only |
| S-2 | Relational design (PostgreSQL/MySQL): normalization and when to break it, indexing, transactions/isolation, query analysis, safe migrations | EXPLAIN-driven index work, zero-downtime migration, isolation anomaly | ORM-only, no schema ownership |
| S-3 | 12-factor: config/secrets, stateless, disposability, dev/prod parity | graceful shutdown, config via env/secret store, parity decisions | none specific |
| S-4 | Cross-timezone async collaboration, professional written English | distributed team experience, written decision records, PR/spec writing; the CV itself is clear and specific | vague prose; only co-located experience (probe, do not decline) |
| S-5 | Frontend ability (React, Next.js, or Vue) to ship a full slice | shipped user-facing slice end to end | none in the last 2-3 years (probe) |
| S-6 | Product mindset: ambiguity, trade-offs in non-engineer language, ship small to learn | examples of killing/shrinking a feature, talking to PM/design | "implemented requirements" only |

## Nice to have (weight 1)

| id | JD item |
|---|---|
| N-1 | gRPC, HTTP/2, streaming, SSE (real-time / AI streaming) |
| N-2 | React/Next.js at depth (SSR/RSC, routing, data fetching, performance) |
| N-3 | CI/CD ownership with quality and security gates |
| N-4 | Infrastructure as Code (Terraform, Pulumi, Helm) |
| N-5 | Observability / SRE (OpenTelemetry, APM, SLOs, error budgets, on-call, incidents) |
| N-6 | Queues, background jobs, event-driven architectures |
| N-7 | SaaS, media streaming (HLS/M3U8), or distributed international team |

## Probes that always run (the JD names them)

1. Walk a system you designed, why it is shaped that way, what you would change now. (G-1, G-2)
2. Critique this design and say what breaks at scale. (G-5, C-1)
3. A time an agent produced plausible-but-wrong code: how you caught it and which fundamental caught it. (C-2)
4. "The agent wrote it" and the defect reached main. Whose is it? (accountability.author_of_record)
