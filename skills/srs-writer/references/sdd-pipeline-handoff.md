## §1 — SDD pipeline commands after SRS approval

| Next step | When | What it does with the SRS |
|---|---|---|
| `/sdd-intake <path-to-srs.docx>` | SRS is approved, ready to implement | Scores readiness dimensions, extracts every atomic requirement into `docs/input/requirements-inventory.json` (REQ-NNN entries with source citations) |
| `/sdd-clarify <slug>` | After intake passes | Resolves remaining open decisions before spec authoring — paste the SRS as input |
| `/sdd-specify <slug>` | After clarify passes | Reads the SRS use case flows, activity steps, and business rules to produce `spec.md` (user stories, FRs, ACs) |
| `/sdd-trace-audit <slug>` | After implementation | Audits the full chain `REQ (SRS) → FR (spec.md) → TC → Task` — the SRS is the chain's root |

Place the SRS `.docx` in `docs/input/` so all three commands find it without a full path.
