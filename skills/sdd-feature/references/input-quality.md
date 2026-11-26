# Input Quality & Critical Rules

## §1 — Input document quality

Input docs (SRS, requirements, design docs) must be written specifically before this pipeline runs.
- Exact behavior, not intent: "Clicking Save writes the record and shows a toast" not "Save should work"
- Named actors: "the project owner" not "the user"
- Measurable targets: "response under 200ms" not "fast"
- No open questions, TBD, or placeholder text

If any requirement is vague or undecided, run **`/sdd-clarify <slug>`** first.
`/sdd-clarify` blocks the pipeline until every unclear requirement, open decision, and unconfirmed
visual has a written answer. Only proceed here once it reports PASSED.

## §2 — Critical rules

0. **Never assume from images, HTML, Figma, or prototypes — always confirm first.** These inputs may contain useful information and can be used as input. But never assume that what is visually observable is the correct intended behavior. Before the spec is complete, every behavioral detail derived from a visual source must have a `[NEEDS CLARIFICATION: I see X — please confirm]` marker and a written confirmation from the user. The pipeline cannot advance past spec while unconfirmed visual assumptions remain. If unsure whether the input is sufficient, run `/sdd-intake` first.
1. **Triage first** — classify XS/S/ML before authoring anything; XS skips the pipeline entirely.
2. **Never advance past a blocked gate** (exit 1) — stop, fix, re-validate, then continue.
3. **Stop after tasks** — do NOT implement; hand off to `/sdd-implement <slug>`.
