# em-pi harness adoption proof run

## Problem
The em harness machinery (lifecycle.db, task board, SDD pipeline) is installed in em-pi but has never been used — all tables are empty. We need to prove the pipeline works end-to-end on this repo.

## Goal
Drive a small, real feature through the full pipeline:
1. docs/input → sdd-intake → sdd-clarify → sdd-specify → sdd-plan → sdd-tasks
2. em import-tasks loads the tasks into lifecycle.db
3. At least one task row appears in sdd_tasks

## Scope
Feature: add a `gitnexus-pr-review` skill to em-pi (mirrors what em has).
This skill is referenced in the AGENTS.md multi-agent section but doesn't exist as a SKILL.md.
Small enough for XS/S lane, concrete enough to spec.

## Constraints
- Must use the installed `em` CLI tools for all tracking
- lifecycle.db sdd_tasks must have >0 rows after import
- Must pass `just check` throughout
