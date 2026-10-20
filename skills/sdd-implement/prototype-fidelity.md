# Prototype-to-Code Fidelity: 3-Way Diff Procedure

Apply to any task implementing a form, modal, dialog, or UI component.

The spec is a derived artifact. The prototype source is the ground truth. After writing the code,
verify the full chain: **prototype source → spec field-order table → generated code**. A mismatch
at either step is a bug — even if code matches the spec, the spec may have paraphrased the prototype.

Step-by-step:
1. **Locate the prototype source** — read the `> Source:` citation in `spec.md`'s Visual Requirements
   section; it names the actual file(s). If the spec has no citation, discover them:
   ```bash
   ls docs/input/<ticket>/   # list all files — the HTML file(s) may have any name
   ```
   There may be multiple HTML files per ticket (any name). Read each one that contains
   the form/modal being implemented. Never assume the filename.
2. **Extract from prototype** — collect labels in DOM order:
   `re.findall(r'class="form-label"[^>]*>(.*?)</label>', html, re.DOTALL)` for HTML.
   Also collect: button labels from the footer, hint strings from `form-hint` divs, conditional
   section visibility from the JS handler. This is Column A.
3. **Extract from spec** — read the `### Form / Modal Field Order` table in `spec.md`.
   This is Column B. If the table is absent, the spec skipped this step — fall back to Column A only.
4. **Extract from code** — list every `label=`, `InputLabel`, `Typography` label, button text, and
   `helperText` in the component you just wrote. This is Column C.
5. **3-way diff** — A vs B vs C must all agree:
   - A ≠ B → spec paraphrased the prototype; fix the spec AND the code to match A
   - B ≠ C → implementation diverged from spec; fix the code to match B (which must equal A)
   - A = B ≠ C → implementation bug; fix C
   - Any mismatch → do NOT mark the task done until all three columns agree
6. **Document the result** in the commit message: `Fidelity: prototype/spec/code ✓` or list each
   discrepancy found and fixed.
