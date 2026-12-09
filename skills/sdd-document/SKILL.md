---
name: sdd-document
description: Generate or update documentation via Reverse RAG
tags: [sdd, documentation, reverse-rag]
---

Generate or update project documentation based on source code analysis.

## Instructions

1. Use `search_project` to check existing documentation style, patterns, and terminology
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. Run `em template doc` (shell — mcp_run cannot run em) to read the doc template
4. Use `mcp_run` to scan project structure:
   - `tree -L 2 -I node_modules` for directory overview
   - `find . -type f \( -name "*.js" -o -name "*.ts" -o -name "*.py" \) | grep -v node_modules | head -30` for source files
   - `ls -la server/ core/ public/ lib/ src/` for key directories (if they exist)
5. Use `mcp_run` to read representative code samples:
   - Check file size first: `wc -l filename`
   - Read small files: `cat filename` (if under 500 lines)
   - Read large files in chunks: `head -n 300 filename` or use `search_project` with keywords
6. Use `mcp_run` to check existing package info: `cat package.json` for dependencies and scripts

## Documentation type to generate

$ARGUMENTS

Options: `readme`, `api`, `architecture`, `contributing`, or `all`

## What to produce
See `references/doc-templates.md` §1 for required sections per type (README: title/features/prereqs/install/quickstart/usage/config/links; API: endpoints/params/returns/examples/errors; ARCHITECTURE: overview/stack/components/flow/files/decisions/integrations; CONTRIBUTING: setup/workflow/style/testing/PR/issues).

## Rules

- Follow existing documentation style from `search_project` results
- Include code examples inline with proper syntax highlighting (```language)
- Use markdown tables for structured data (parameters, return values)
- Reference constitution principles in CONTRIBUTING.md
- Cross-reference between docs:
  - README → links to API, ARCHITECTURE, CONTRIBUTING
  - API → links to ARCHITECTURE for component details
  - ARCHITECTURE → links to CONTRIBUTING for development setup
- Save to `docs/` directory using `[FILE: docs/{type}.md]` format
- If generating `all`, produce all four documentation types
- Check for existing docs first and update/enhance rather than completely replacing

## Output format

For each document generated, wrap it in a file block:

```
[FILE: docs/README.md]
# Project Name

[Content here]
```

When finished, report:
- Files generated
- Sections included per file
- Total line count
- File paths
- Suggest next steps (e.g., run `em index --changed` to add these docs to RAG)

## Documentation Freshness Tracking

```bash
em record-freshness docs/README.md server,core,public
```

This enables the dashboard to alert when source code changes and documentation may need updating.
(If the `em` CLI is unavailable, skip this step and mention it in the report.)
