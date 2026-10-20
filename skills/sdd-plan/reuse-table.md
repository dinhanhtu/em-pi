## Reuse Table (required in every plan)

Before listing file changes, run `em inventory` to generate `.em-sdd/inventory/inventory.json`.
Then include a `## Reuse Table` section in `plan.md` that classifies every UI element (from
wireframe/figma/html) and every function/service in the plan:

| Element | Decision | Target (inventory id) | Justification (required for NEW) |
|---------|----------|------------------------|-----------------------------------|
| ExampleComponent | REUSE | ExampleComponent@src/ui/Example.tsx | — |
| helperFn | EXTEND | helperFn@src/lib/helpers.ts | adding a second param |
| NewWidget | NEW | — | no existing widget covers this data shape |

- `REUSE <id>` — use the existing entry as-is; `id` is `name@source_file` from inventory.json.
- `EXTEND <id>` — build on an existing entry; describe the extension in Justification.
- `NEW — <justification>` — only when nothing in the inventory fits; **justification is required**.
- For features with nothing reusable, write one line: `Reuse Table: none (no reusable elements)`

**The `em validate <slug> plan` gate blocks if:** the table is missing (no `none` marker either),
or any `NEW` row has an empty justification. Run the gate after writing plan.md; fix before advancing.

For figma/wireframe → plan: map **each wireframe region** to an inventory component (or justified NEW).
