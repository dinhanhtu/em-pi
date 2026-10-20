# Writing rules

Observed in the approved Koufu SAD, Technology Stack and flow documents. Follow them when drafting.

## Truthfulness

- Every statement comes from a supplied document or is a design choice. Mark design choices **(proposed)**. Mark choices waiting on the client **(TBC)**. Mark open questions **Q-xxx** and define each ID in the clarification-questions file.
- Cite the source next to external facts: document short code and section (for example `KEA opt=2`, `RDCS §5`). Define the short codes once, near the top.
- Never invent a number, vendor, price or deadline. If a source does not say, write the question, not a guess.
- Fixed items stated by the client are stated flatly. Do not hedge them.

## Style

- Short declarative sentences. No marketing language, no "robust", "seamless", "cutting-edge".
- Lists open with a bold lead-in: `**Pull.** A scheduler starts the sync ...`. The lead-in is the point; the sentence is its evidence.
- Commitments and principles are numbered, each with a one-line reason.
- One idea per table row. Tables carry catalogues (modules, integrations, risks, glossary); prose carries reasoning.
- Explain *why a boundary or choice sits where it does*, not only what it is. Contested cuts get their own subsection.
- Singapore/British spelling when the client is Singapore-based (authorisation, catalogue).

## Structure

- Level 1 = numbered section (`# 4. Solution Architecture`), level 2 = `4.1 Title`, level 3 = `4.1.1 Title`. Number by hand; `check` warns on skips and repeats.
- Version History table first, then the legend sentence about (proposed) and Q-xxx, then contents, then the figure and table lists.
- Each key flow: a short narrative as a bold-lead-in list, then the sequence diagram, then `Figure N. Name - Sequence`.
- End the document with an Appendix glossary.

## Diagrams

- Sequence diagrams use `autonumber`, short participant aliases, and a `Note over` for every open point.
- Container/context views use `flowchart` with `classDef` colours: person, container, store, external.
- Keep node labels short; `<br/>` for a second line, `<b>` for the name.
- If a diagram has more than about 8 participants the printed docx scales it small; the html version has a zoom button. Prefer splitting it.

## Before you call it done

1. `docgen.py check <doc.md>` returns 0 errors and every warning is understood.
2. Every `Q-xxx` is defined; every `(proposed)` is a real choice.
3. Build and open the docx: cover, header logo, footer page numbers, contents (Word: right-click the contents, Update Field), figures and tables.
4. Bump the version and add a Version History row for every re-issue.
