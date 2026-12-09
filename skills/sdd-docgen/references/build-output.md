## §1 — Build output details per format

- **docx**: pandoc with a generated reference document. A4, brand fonts and accent, numbered figure/table captions, table header fill and repeating header rows, column widths from content length, cover page (logo, title, subtitle, team, address, version/date/status), page header (logo + short title), page footer (title, version, company, Page X of Y), Word TOC field, optional page break before each level-1 heading, document properties.
- **html**: one self-contained file. Sidebar index with scroll tracking, brand-coloured header, pre-rendered SVG diagrams with a full-size zoom overlay, tick-box review lines persisted in the browser, print stylesheet.
- **logo**: PNG or JPEG from `brand.json` or front matter. Missing file is a warning, not an error.
- **index tables**: `<!-- docgen:figures -->` and `<!-- docgen:tables -->` emit List of Figures and List of Tables; `<!-- docgen:toc -->` the contents.
