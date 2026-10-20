# Markdown conventions understood by docgen

Pandoc markdown with these additions. Anything else renders as plain pandoc markdown.

## Front matter

Flat `key: value` lines between `---` fences. Nested YAML is not supported.

| Key | Required | Meaning |
|---|---|---|
| `doc_type` | yes | `sad`, `techstack`, `flow`, `flow-draft` |
| `title` | yes | Cover title / page title |
| `version` | yes | Shown on cover, in the footer, in docx properties |
| `date` | yes | Shown on cover |
| `subtitle` | no | Document kind, e.g. "Software Architecture Document" |
| `author` | no | Docx author property; html header |
| `status` | no | Cover/header chip, e.g. "Draft", "For review" |
| `questions` | no | Path (relative to the doc) of the clarification-questions file; `check` verifies every `Q-xxx` exists in it |
| `brand` | no | Path to a `brand.json`; default lookup is `brand.json` beside the doc, then one level up, then the skill default |
| `logo` | no | Logo path relative to the doc; overrides `brand.json` |
| `cover` | no | `false` removes the generated cover/header block (use when the md carries its own H1) |
| `table_captions` | no | `false` stops automatic "Table N." captions (explicit `Table:` lines still apply) |
| `output_name` | no | Output file stem; default is the md file name |

## Markers (HTML comments, one per line)

| Marker | docx | html |
|---|---|---|
| `<!-- docgen:toc -->` | Word TOC field (levels per doc type), with a static list as cached result | linked list of headings |
| `<!-- docgen:figures -->` | List of Figures table (No., Figure, Section) | same |
| `<!-- docgen:tables -->` | List of Tables table | same |
| `<!-- docgen:pagebreak -->` | page break | print page break |

All other HTML comments are stripped from the output: use them for authoring notes.

## Diagrams

Fenced ```` ```mermaid ```` blocks. Rendered with mermaid-cli (PNG for docx, inline SVG with a zoom button for html). Caption, first match wins:

1. `caption="..."` on the fence line: ```` ```mermaid caption="Checkout" ````
2. A `Figure N. Title` line directly under the block (the number is ignored and replaced by the real one)
3. A bold-only line directly above the block: `**C1 - System context**`
4. The nearest heading

Figures and tables are numbered in document order.

## Tables

Pipe tables. Column widths follow content length automatically. The caption is, first match wins: a `Table: Title` line directly above, then the nearest heading. A table whose header cells are all empty is treated as a key/value block: no caption, no number.

## Review lines (flow only)

One paragraph on one line: `☐ item one  ☐ item two`. The html turns it into a "Review" box of check boxes whose state persists in the browser (localStorage, keyed per document and section). In docx it stays as text.

## Step markers (flow documents)

`📄` taken from a supplied document (cite the section), `🧩` our proposal, `❓ Q-xxx` open point.

## Images

`![alt](path/to/file.png)` relative to the md. Missing files fail `check`.

## Logo and brand

`brand.json`:

| Key | Meaning |
|---|---|
| `company`, `team`, `address[]` | Cover block and footer |
| `logo`, `logo_width_in` | PNG or JPEG, relative to the brand file. Used on the cover (width `logo_width_in`) and in the page header (0.38 in high). Missing file: build continues without it and warns |
| `accent` | Hex colour without `#`: headings, table header fill, rules, html accent |
| `font`, `mono_font` | Body and code fonts (Word falls back if not installed) |
