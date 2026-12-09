# Lint Finding Kinds

## §1 — Kind → Meaning → Action

| Kind | What it means | Action |
|---|---|---|
| `collision` | Two skills claim the same phrase | Step 2 |
| `malformed_skill` | Missing description or too long | Fix the field, re-run |
| `orphan_phrase` | Table row names a nonexistent skill | Remove the row or create the skill |
| `phraseless_skill` | Skill has no trigger phrase | Add one to the description or table |
| `invalid_exemption` | Exemption owners don't match actual claimants | Update the exemption |
