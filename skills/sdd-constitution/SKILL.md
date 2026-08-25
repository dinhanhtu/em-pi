---
name: sdd-constitution
description: Create or update project constitution with core principles
tags: [sdd, governance, principles]
---

Create or update the project constitution for this AI Workspace project.

## Instructions

1. Use `search_project` to find any existing constitution or project principles
2. Use `mcp_run` to inspect the current project structure: `ls -la`, `cat package.json`, `tree -L 2 --dirsfirst`
3. Read the existing constitution at `specs/constitution.md` if it exists

## What to produce

A `CONSTITUTION.md` that defines:
- **Core Principles** (7 max): What this project values above all else (e.g., local-first, spec-driven, portable)
- **Tech Stack**: Runtime, UI, storage, protocols, CLI agents
- **Security Requirements**: Key constraints, API key handling, sandboxing
- **Development Workflow**: The SDD pipeline steps (constitution → specify → plan → tasks → implement → validate)
- **Quality Standards**: What "done" means for this project
- **Governance**: How this document gets amended

## Context from user

$ARGUMENTS

## Rules

- Keep it under 60 lines — this is a living reference, not an essay
- Every principle must be actionable (agents can check compliance)
- Include a version number and date
- If a constitution already exists, propose amendments rather than rewriting from scratch
- Save the result to `specs/constitution.md`

When finished, confirm the file was saved and summarize what changed.
