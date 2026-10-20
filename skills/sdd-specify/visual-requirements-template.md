## Visual Requirements

> Source: `specs/{slug}/design-reference.md` — implementers MUST match exactly.

### Design Tokens
[List the token variables used by this feature's components]

### Form / Modal Field Order
> Source: `docs/input/<ticket>/*.html` — discover the file(s) first, then quote verbatim from them.
> The filename is NOT always `prototype.html` — list every HTML file found and read each one.
> Implementers MUST use these exact strings; do NOT paraphrase.

**Step 1 — discover source files:**
```bash
ls docs/input/<ticket>/          # list all files; note every *.html
```
There may be multiple HTML files per ticket (any name). Read each one that contains
the form/modal being specified.

**Step 2 — extract in DOM order from each relevant file:**
`re.findall(r'class="form-label"[^>]*>(.*?)</label>', html, re.DOTALL)` — strip inner HTML tags for
plain text; keep inline annotations (e.g. `Optional`, `Auto-recorded`) as part of the label string.
Also extract: button labels from `modal-footer`, hint strings from `form-hint` divs, conditional
section IDs and their trigger condition from the JS event handler.

**Step 3 — produce a table for each modal, citing the actual filename:**

| # | Label (verbatim from source) | Source file:line | Type | Required | Condition |
|---|---|---|---|---|---|
| 1 | `"<exact label text from source>"` | `<actual-filename>.html:L<N>` | text \| date \| select \| textarea \| file-upload \| readonly | ✅ \| optional | always \| `<trigger field> = <value>` |
| … | … | … | … | … | … |

Below the table, list verbatim (citing actual filename:line):
- **Button labels** (footer): `"<label>"` · `"<label>"` — source: `<actual-filename>.html:L<N>`
- **Hint strings**: `<field>` → `"<exact hint text>"` — source: `<actual-filename>.html:L<N>`
- **Inline annotations**: `"<label>"` carries `<annotation text>` span — source: `<actual-filename>.html:L<N>`

### Component Specifications
For each component from the design reference:
- **ComponentName**: [one-line description]
  - Layout: [exact values from design-reference]
  - States: default / hover / active / disabled / [feature-specific states]
  - Key measurements: [padding, height, font-size, border-radius from reference]

### Responsive Behavior
For each component or layout area:
- **Mobile (≥320px):** [describe layout — e.g. single column, stacked, hidden sidebar]
- **Tablet (≥768px):** [describe layout — e.g. two columns, condensed nav]
- **Desktop (≥1280px):** [describe layout — e.g. full sidebar visible, max-width container]
- No horizontal scroll at any breakpoint.

### Acceptance Criteria (visual)
- **Given** [page loads], **When** [user sees component X], **Then** [exact visual state
  from design-reference, e.g. "active tab has 2.5px bottom border in `--brand` color"]
- **Given** [modal opens], **When** [user sees form], **Then** [fields appear in exact prototype order with exact label text]
- **Given** [viewport is mobile ≤767px], **When** [user views the page], **Then** [layout matches mobile spec — no horizontal overflow]
