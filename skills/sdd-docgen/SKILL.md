---
name: sdd-docgen
description: "Generate branded client deliverables (Software Architecture Document, Technology Stack, Flow Sequence Diagrams, Draft Sequence Diagram) as .docx/.html from a quotation CSV/XLSX, requirements docs and API specs: cover with logo, header/footer, contents, figure/table lists, mermaid diagrams. Trigger: write the SAD, architecture document, technology stack doc, flow sequence diagrams, generate docx from markdown, add logo to document."
tags: [docs, docx, html, sad, architecture, sequence-diagram, mermaid, pandoc, deliverable]
---

# SDD Docgen: branded deliverables from markdown

Turns source files (quotation CSV/XLSX, requirements `.docx`, API spec PDFs) into four document types. You write the markdown; the scripts build the `.docx`/`.html`. The markdown is the source of truth: never edit a generated file.

| `doc_type` | Deliverable | Default outputs |
|---|---|---|
| `sad` | Software Architecture Document | `.docx` + `.html` |
| `techstack` | Technology Stack | `.docx` |
| `flow` | Flow Sequence Diagrams for Confirmation (tick-box review) | `.html` |
| `flow-draft` | Draft Sequence Diagram (diagrams only) | `.html` |

## Reference files: load before acting

| File | Read when |
|---|---|
| `references/doc-types.md` | Always: section purposes and which source feeds which section |
| `references/writing-rules.md` | Always before drafting: (proposed)/Q-xxx rules, style, definition of done |
| `references/md-conventions.md` | Before using markers, captions, review lines, brand or logo |

## Tool

`SKILL_DIR` is `.claude/skills/sdd-docgen` in this repo, else `~/.claude/skills/sdd-docgen` (or the skill folder of the agent you run in).

```bash
DG="python3 $SKILL_DIR/scripts/docgen.py"
$DG ingest <file>... --out docs/input/sources      # csv/xlsx/docx/pptx/pdf/md -> markdown + _sources.md index
$DG init   <doc_type> docs/output --title "Koufu Mobile Ordering" [--version 1.0] [--author ...]
$DG check  "docs/output/<doc>.md"                   # lint: front matter, placeholders, tables, images, numbering, Q-xxx
$DG build  "docs/output/<doc>.md" [--formats docx,html] [--out DIR] [--no-render] [--keep]
```

Requirements: `pandoc` and `python3` (stdlib only). Diagrams need Chrome/Chromium plus `mmdc`, `bunx` or `npx` (mermaid-cli is fetched on first use). `.pdf` ingest needs `pdftotext`. Set `PUPPETEER_EXECUTABLE_PATH` if Chrome is not on `PATH`. Offline or no Chrome: `--no-render` keeps html diagrams live (needs network when opened); docx always needs the renderer.

## Workflow

1. **Confirm inputs with the user** (ask only what the repo cannot answer): document type(s), project name and version, which source files are authoritative, logo file and brand (`brand.json`: company, address, accent colour), existing clarification-questions file.
2. **Ingest.** Run `ingest` on every source. Read `_sources.md`, then the converted files. The CSV converter turns the quotation into a numbered work-breakdown tree and flags duplicate WBS numbers: report those to the user, do not silently fix them.
3. **Scaffold.** `init` copies the template and fills the front matter. The template holds `«placeholders»` and `<!-- guidance -->` comments.
4. **Draft** section by section from the sources, following `references/doc-types.md` and `references/writing-rules.md`. Replace every `«...»`. Mark design choices `(proposed)`, open points `Q-xxx`. Cite source sections. If a source does not say, write a question, never a guess.
5. **Check.** `check` must return 0 errors. Read every warning.
6. **Build.** Run `build`. Fix mermaid errors by diagram number; the message names the failing diagram.
7. **Verify the output**: open the `.html` (diagrams visible, sidebar, zoom) and the `.docx` (cover, header logo, footer page numbers, contents, figure/table lists). In Word, right-click the contents and choose Update Field; until then it shows a static heading list.
8. **Re-issue.** Bump `version`, add a Version History row, rebuild. Keep the `.md` in git; generated files may be committed beside it when the client needs them.

## What the build does

- **docx**: pandoc with a generated reference document. A4, brand fonts and accent, numbered figure/table captions, table header fill and repeating header rows, column widths from content length, cover page (logo, title, subtitle, team, address, version/date/status), page header (logo + short title), page footer (title, version, company, Page X of Y), Word TOC field, optional page break before each level-1 heading, document properties.
- **html**: one self-contained file. Sidebar index with scroll tracking, brand-coloured header, pre-rendered SVG diagrams with a full-size zoom overlay, tick-box review lines persisted in the browser, print stylesheet.
- **logo**: PNG or JPEG from `brand.json` or front matter. Missing file is a warning, not an error.
- **index tables**: `<!-- docgen:figures -->` and `<!-- docgen:tables -->` emit List of Figures and List of Tables; `<!-- docgen:toc -->` the contents.

## Rules

- Never edit generated `.docx`/`.html`; change the `.md` and rebuild. A `.docx`/`.xlsx` that is not generated by docgen (client-supplied source) is edited with the `office-edit` skill, never with a throwaway script.
- Never add a hand-typed cover page, page numbers or contents list: `check` warns, and the build already makes them.
- Do not guess facts. Anything not in a source is `(proposed)` or a `Q-xxx`.
- Do not change the client brand: logo and colours come only from `brand.json`.
- Human in the loop: show the user the open questions and proposed choices before issuing a final version.

## Limits

- Very wide diagrams (more than about 8 participants) print small in the docx; split them or point readers to the html.
- Contents page numbers appear only after Word updates the field.
- Rendering was verified with LibreOffice; Word itself was not available in the dev environment.
- Only PNG and JPEG logos are supported (no SVG).
