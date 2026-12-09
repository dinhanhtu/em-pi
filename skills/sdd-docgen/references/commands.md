## §1 — em docgen sub-commands and runtime requirements

```bash
DG="em docgen"
$DG ingest <file>... --out docs/input/sources      # csv/xlsx/docx/pptx/pdf/md -> markdown + _sources.md index
$DG init   <doc_type> docs/output --title "Koufu Mobile Ordering" [--version 1.0] [--author ...]
$DG check  "docs/output/<doc>.md"                   # lint: front matter, placeholders, tables, images, numbering, Q-xxx
$DG build  "docs/output/<doc>.md" [--formats docx,html] [--out DIR] [--no-render] [--keep]
```

Requirements: `pandoc` on `PATH`. Diagrams need Chrome/Chromium plus `mmdc`, `bunx` or `npx` (mermaid-cli is fetched on first use). `.pdf` ingest needs `pdftotext`. Set `PUPPETEER_EXECUTABLE_PATH` if Chrome is not on `PATH`. Offline or no Chrome: `--no-render` keeps html diagrams live (needs network when opened); docx always needs the renderer.
