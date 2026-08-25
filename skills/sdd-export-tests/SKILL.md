---
name: sdd-export-tests
description: Export the testcases.json generated in the SDD pipeline into a CSV file compatible with ITSM/Test Management tools.
tags: [sdd, qa, testcases, csv, export]
---

# SDD Export Tests

Export `specs/<slug>/testcases.json` → `specs/<slug>/testcases.csv` for import
into ITSM or test management tools. Works on all platforms (no Python required).

## Instructions

1. Identify the feature slug from `$ARGUMENTS` or ask the user.
2. Call the MCP tool:
   ```
   export_testcases({ slug: "<slug>" })
   ```
3. Report the output path and column list from the tool response.
   - If the tool errors with "testcases.json not found", instruct the user to run
     `/sdd-testcases <slug>` first.

$ARGUMENTS
