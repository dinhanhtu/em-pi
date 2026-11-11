# Step 2b — Post-Schema Hook (Prisma projects only)

Run after any task that touches `prisma/schema.prisma` or adds/modifies a migration, **before proceeding to lint**.

```bash
npx prisma generate
```

- Verify output says `Generated Prisma Client` with **no version mismatch warning**.
- If versions mismatch (`prisma@X.Y.Z` vs `@prisma/client@A.B.C`): regenerate with the client's exact version:
  ```bash
  npx prisma@A.B.C generate
  ```
- Stage generated client changes if tracked, or note in the commit message that `prisma generate` must be re-run in consuming environments.

**HARD GATE:** do not mark a schema task done without confirming the generated client compiles against the new schema. A stale client causes runtime TS errors that per-file lint alone will not catch.

**Preferred verify via MCP:**
```
check_schema_drift({ prisma_root: "resource-planning-be-nodejs" })
```
`OK` → proceed. `DRIFT` → run the fix command it prints, re-call until `OK`.
