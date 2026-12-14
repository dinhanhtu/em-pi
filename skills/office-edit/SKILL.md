---
name: office-edit
description: "Make and edit PowerPoint, Word, Excel and PDF files with `em office` instead of throwaway scripts: build a .pptx from markdown, edit .pptx/.docx/.xlsx in place (text, tables, cells, slides), split/merge/read .pdf. Trigger: make a powerpoint, create slides, build a deck, update the pptx, edit this docx, edit the Word document, change a cell in the xlsx, add a row to the table, extract pdf pages, merge pdfs."
tags: [docs, docx, xlsx, pptx, powerpoint, slides, pdf, office, edit, spreadsheet, word]
---

# Office edit: make and change pptx / docx / xlsx / pdf without writing scripts

**Never write a temporary Python/Node script to edit an office file.** Use `em office`: it edits the OOXML in place, keeps everything it does not touch byte-identical (styles, headers, images, charts, macros, custom XML), applies a batch atomically (all ops succeed or nothing is written), and re-reads what it wrote before replacing the original.

Use this for files that are the source of truth (a client's `.docx`, a quotation `.xlsx`). A document generated from markdown by `sdd-docgen` is the opposite: change the `.md` and rebuild.

```bash
OFFICE="em office"
```

`pptx build` needs `pandoc`; PDFs need poppler (`pdfinfo`, `pdftotext`, `pdfseparate`, `pdfunite`, `pdftoppm`).

## Workflow

1. **Look first.** `outline` / `find` / `dump` tell you the addresses. Never guess a block or table number.
2. **Write the edits as data**, not code: a JSON list of ops piped to `apply` (heredoc, no file needed).
3. **`--dry-run` first** when the edit is large or the anchors are fuzzy; then run it for real.
4. **Check** by re-running `outline`/`show`/`dump`, or `pandoc FILE.docx -t plain` for the reading view. Use `--out NEW.docx` to keep the original.

## docx

```bash
$OFFICE docx outline FILE.docx                 # [n] style  text   +  TABLE Tn RxC (block numbers, table numbers)
$OFFICE docx show FILE.docx --table 2          # every cell: r2: c1='..' | c2='..'
$OFFICE docx show FILE.docx --block 7          # full text of one paragraph
$OFFICE docx find FILE.docx "v0.1"             # where it occurs: block n, table/row/col, header/footer
$OFFICE docx replace FILE.docx "v0.1" "v0.2"   # one-liner: all body, tables, headers, footers; --count N, --regex, --scope body
$OFFICE docx insert-image FILE.docx --after "Executive Summary" --image logo.png --width 4in --caption "Figure 1"
$OFFICE docx apply FILE.docx - <<'EOF'
[
  {"op": "set_cell", "table": 1, "row": 2, "col": 2, "text": "https://sandbox.example/api/v1"},
  {"op": "add_row", "table": 1, "cells": ["UAT-2", "https://uat2.example/api/v1", "Extra"]},
  {"op": "insert_para", "after": "1.3 Environments", "text": "Sandbox resets nightly."},
  {"op": "insert_image", "after": "Overview", "image": "/tmp/arch.png", "width": "5in", "caption": "Figure 1: Architecture", "alt": "architecture diagram"},
  {"op": "insert_image", "after": "Deployment", "image": "/tmp/deploy.png", "width": "4in", "align": "left"},
  {"op": "replace", "find": "July 2026", "replace": "August 2026"}
]
EOF
```

| op | fields | notes |
|---|---|---|
| `replace` | `find`, `replace`, `regex?`, `count?`, `scope?` (`all`/`body`), `optional?` | Works across run splits (Word splits one sentence into many runs); the replacement takes the formatting of the run where the match starts. Zero hits is an error unless `optional`. No newline in `replace`. |
| `set_text` | `at`, `text` | Replace a paragraph's whole text; keeps paragraph style and first-run formatting. `\n` makes a line break. Refuses paragraphs containing fields (contents entries, page numbers): use `replace`. |
| `set_cell` | `table`, `row`, `col`, `text` | 1-based. A merged cell counts once. |
| `add_row` | `table`, `cells`, `after?` | Clones row `after` (default last) so borders/shading carry over; a repeated-header flag is not copied. Fewer values than cells blank the rest. |
| `delete_row` | `table`, `row` | |
| `insert_para` | `after`/`before`, `text`, `style?`, `nth?` | `style` is a style id or name (`"Heading 2"`). Without it the paragraph looks like its neighbour, except after a heading, where it becomes body text. |
| `delete_block` | `at`, `nth?` | Paragraph or whole table. |
| `insert_table` | `after`/`before`, `like`, `rows` | Clones table `like` (borders, widths, header style) and fills `rows`; row count adapts, keep the column count equal. Anchor must be a top-level block. |
| `insert_image` | `after`/`before`, `image`, `width?`, `height?`, `alt?`, `caption?`, `align?` | Embeds a PNG, JPEG, or GIF inline. `image` is a path (absolute or cwd-relative). `width`/`height` accept `in`, `cm`, or `px` (e.g. `"5in"`, `"15cm"`, `"480px"`); if only one is given the other is computed from the aspect ratio; both omitted → page text width. `align`: `center` (default), `left`, or `right`. `caption` appends a Caption-styled paragraph. The op adds the media part, content-type Default, and an image relationship automatically; safe to repeat in one batch. |

**Anchors** (`at`, `after`, `before`): a block number from `outline`, or a text fragment that must match exactly one paragraph (`nth` picks one of several; ambiguity is an error). **Block numbers shift as ops insert or delete within one batch**: prefer text anchors, or order ops bottom-to-top.

## xlsx

```bash
$OFFICE xlsx sheets FILE.xlsx                        # name and used range
$OFFICE xlsx dump FILE.xlsx --sheet Data --range A1:F20   # ref <TAB> JSON value <TAB> =formula; --limit N
$OFFICE xlsx set FILE.xlsx Data B3 42                # value is JSON: 42 number, '"007"' text, '=SUM(B1:B2)' formula
$OFFICE xlsx replace FILE.xlsx "old" "new" --sheet Data
$OFFICE xlsx apply FILE.xlsx - <<'EOF'
[
  {"op": "set", "sheet": "Data", "cells": {"A2": "Widget", "B2": 12.5, "C2": "=B2*2", "D2": true}},
  {"op": "append_row", "sheet": "Data", "values": ["Gadget", 7, "=B3*2"]},
  {"op": "clear", "sheet": "Data", "ranges": ["E2:E9"]}
]
EOF
```

| op | fields | notes |
|---|---|---|
| `set` | `sheet?`, `cells` `{ref: value}` | Value: string, number, boolean, `null` (empty), or `"=FORMULA"`. Existing cell style is kept. `sheet` may be omitted only for one-sheet workbooks. |
| `append_row` | `sheet?`, `values`, `start?` (column), `like_row?` | New row under the last one; number/date styles copied from the last row. |
| `clear` | `sheet?`, `ranges` | Empties values/formulas, keeps style. |
| `replace` | `find`, `replace`, `sheet?`, `regex?`, `optional?` | Text cells only; formula cells are skipped; rich-text formatting inside a replaced cell is flattened. |

Only the named cells change, so charts, images, validation and macros survive. After any edit the workbook is flagged to recalculate on open and the calc chain is dropped, so formula results are stale until Excel/LibreOffice opens it (readers that never recalculate, e.g. pandas, see the old cached values). Overwriting the anchor of a shared or array formula is refused. Inserting or deleting rows/columns, adding sheets, and charts are not supported.

## pptx

```bash
$OFFICE pptx build deck.md --out deck.pptx [--template brand.pptx] [--slide-level 2]   # new deck from markdown
$OFFICE pptx outline FILE.pptx                  # slide n [layout], text shapes [i] name: text, tables Tn, notes
$OFFICE pptx show FILE.pptx 3 [--table 1]       # full text of slide 3 (all shapes + notes), or one table
$OFFICE pptx find FILE.pptx "Phase 1"           # slide n [shape] / table cell / notes
$OFFICE pptx replace FILE.pptx "Q3" "Q4"        # all slides and notes; --scope slides, --regex, --count N
$OFFICE pptx apply FILE.pptx - <<'EOF'
[
  {"op": "set_text", "slide": 2, "shape": "Content Placeholder 2", "text": "First point\nSecond point"},
  {"op": "set_cell", "slide": 3, "table": 1, "row": 2, "col": 2, "text": "Sep"},
  {"op": "set_notes", "slide": 3, "text": "Mention the freeze."},
  {"op": "duplicate_slide", "slide": 2},
  {"op": "move_slide", "slide": 4, "to": 2}
]
EOF
```

**Making a deck**: write the markdown, then `build`. Front matter `title`/`subtitle`/`author` makes the title slide; each `#` (or the highest heading level that has content below it; `--slide-level` overrides) starts a slide; bullets, pipe tables, images (`![cap](file.png){width=3in}`, relative to the md file) and `::: notes` blocks (speaker notes) are supported. Keep one idea per slide, at most about 6 bullets of under 12 words, and put detail in the notes. Without `--template` the deck is pandoc's plain white theme: for a client deck pass the client's own `.pptx`/`.potx` as `--template` (it supplies theme, fonts, layouts and logo master); get an editable starting template with `pandoc -o brand.pptx --print-default-data-file reference.pptx` and restyle it in PowerPoint. Open the result once before sending: slides are not rendered here, so overflowing text will not be caught.

| op | fields | notes |
|---|---|---|
| `replace` | `find`, `replace`, `regex?`, `count?`, `scope?` (`all`/`slides`), `optional?` | Slides and speaker notes; works across run splits; zero hits is an error unless `optional`. No newline in `replace`. |
| `set_text` | `slide`, `shape`, `text`, `nth?` | `shape` is the number shown by `outline`, the shape's name, or a text fragment unique to one shape. Each `\n` makes a paragraph cloned from the first one, so bullet level and font carry over. |
| `set_cell` | `slide`, `row`, `col`, `text`, `table?` (default 1) | Table on a slide, 1-based. |
| `set_notes` | `slide`, `text` | The slide must already have a notes page (decks built with `::: notes` do). |
| `duplicate_slide` | `slide`, `to?` | Copy goes after the original unless `to` (final position). Notes are not copied. Refused for slides with charts/embedded objects. |
| `move_slide` | `slide`, `to` | |
| `delete_slide` | `slide` | Removes the slide, its notes page and relationships. Refused if another slide links to it. |

Slide and shape numbers shift as ops duplicate, move or delete within one batch: apply structure ops last, or run them in a second `apply`. Decks with PowerPoint sections refuse `duplicate_slide`/`move_slide` (delete works). `outline` hides empty shapes but keeps their numbers. Pictures, charts, SmartArt and shape geometry are not editable here; adding an image to an existing slide is not supported (put it in the markdown and rebuild).

## pdf

PDF has no editable text model: **text and layout cannot be changed in place.** Change the source (docx/md) and re-export. What works:

```bash
$OFFICE pdf info FILE.pdf
$OFFICE pdf text FILE.pdf [--pages 3-5] [--raw]      # layout-preserving; --raw = reading order
$OFFICE pdf extract FILE.pdf --pages 2-4,9 --out part.pdf
$OFFICE pdf split FILE.pdf --out pages/              # page-N.pdf
$OFFICE pdf merge --out all.pdf a.pdf b.pdf
$OFFICE pdf render FILE.pdf --pages 1 --out png/     # PNG to look at a page
```

Scanned PDFs have no text layer; `text` returns nothing for them.

## Rules

- Do not create helper scripts, copies or backups for an edit; `--out` is the only side file.
- If an op fails, nothing was written: fix the op and rerun the whole batch.
- Do not change content the user did not ask to change. Report the op summary lines the tool prints.
- Tracked changes and comments are not editable here (text inside a text box is reached by `replace` but has no block number). Images can be inserted into a docx with the `insert_image` op via `apply` or the `insert-image` subcommand (PNG/JPEG/GIF; xlsx/pptx image insertion is out of scope).
- Convert a binary document to markdown for reading with `em convert FILE [--out FILE.md]` (or `pandoc FILE.docx -t markdown`).

## Limits

- Word, Excel and PowerPoint were not available in the dev environment; output is verified by re-parsing, `pandoc`, relationship/content-type consistency checks and unchanged-part byte comparison, not by opening Office. Open an edited file once when the stakes are high. Slides were not rendered either, so check layout (text overflow) by eye.
- Text split by tabs or fields (page numbers, cross-references) does not match `replace`.
- Namespace prefixes are preserved, XML comments inside edited parts are dropped.
- `--regex` patterns use Rust regex syntax (no lookaround or backreferences); replacements may use `\1` or `\g<name>`.
