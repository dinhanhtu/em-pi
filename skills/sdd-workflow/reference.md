# SDD Workflow — Reference

## Exception Paths

| Situation                              | Use instead                  |
| -------------------------------------- | ---------------------------- |
| Small bugfix (< 10 lines, obvious fix) | `/sdd-fix` command           |
| One-line edit with no ripple effects   | Skip pipeline, edit directly |
| Parallel features                      | See worktree-workflow skill  |

## Key File Locations

| Path                              | Purpose                 |
| --------------------------------- | ----------------------- |
| `docs/input/<slug>.md`            | Idea capture            |
| `specs/<slug>/spec.md`            | Requirements            |
| `specs/<slug>/plan.md`            | Architecture plan       |
| `specs/<slug>/testcases.json`     | Manual test cases       |
| `specs/<slug>/tasks.md`           | Implementation tasks    |
| `specs/<slug>/behaviors.json`     | Behavior store (oracle) |
| `.em-sdd/data/lifecycle.db`       | Task status + tokens    |
| `em validate <slug> <phase>`      | Artifact gate CLI       |

## Conventions

- `just` targets are defined in `Justfile` at the repo root.
- Feature slugs must be kebab-case, no spaces.
- Task IDs follow `EM-<FEAT>-<ROLE>-<NNN>` format.
- Commit specs before creating a worktree — the branch must carry specs.
