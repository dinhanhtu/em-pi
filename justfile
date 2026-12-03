# Recipes for em-pi (TypeScript Pi extension package).
# Mirrors em's justfile discipline adapted for npm/TypeScript.

default:
    @just --list

# Type-check all extensions
typecheck:
    bun run typecheck

# Validate pipeline.json structure and gate-phase correctness
lint-pipeline:
    node scripts/validate-pipeline.mjs

# Lint skill trigger phrases for collisions and orphans
lint-skills:
    em sim skills lint

# Full gate: typecheck + pipeline + skills
check:
    bun run check

# Route-accuracy eval — requires model gateway (BE-018); corpus at .em-sdd/routing-corpus.jsonl
route:
    em sim skills route --corpus .em-sdd/routing-corpus.jsonl --fail-under 80

# Sync skills to all agent command directories
sync-skills:
    em sync-skills

# Index project docs into the RAG store
index:
    em index

# Incremental re-index (only changed files)
index-changed:
    em index --changed

# Import a feature's tasks.md into the task board
import-tasks slug:
    em import-tasks {{slug}}

# Validate a pipeline phase artifact
validate slug phase:
    em validate {{slug}} {{phase}}

# Show pending tasks
tasks:
    em tasks

# Run the tmux/collab mobile dashboard (see mobile/README.md for Tailscale/Cloudflare exposure)
mobile port="4790": build-mobile
    bun run mobile/server.ts --port {{port}}

# Build the React dashboard into mobile/web/dist (the server serves it)
build-mobile:
    bun run build:mobile
