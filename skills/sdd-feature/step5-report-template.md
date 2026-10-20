```
🧭 SDD FEATURE: <slug>  (PROJ <code> · FEAT <code>)  category: <category>
   ✅ specify   spec.md           (US:<n> FR:<n> SC:<n> NFR:<n>)  [warnings: <n>]
   ✅ req-cov   req-coverage.md   (REQ:<n>/<n> ✅  orphan FR:<n>) [N/A if no inventory]
   ✅ behaviors behaviors.jsonl   (behaviors:<n>, domains:<list>)
   ✅ plan      plan.md           (contracts:<n>)                  [warnings: <n>]
   ✅ sa-review sa-review.md      (blocking:0 warnings:<n> ADR:<id|none>)
   ✅ testcases testcases.json    (cases:<n>)                      [warnings: <n>]
   ✅ coverage  tc-coverage.md    (FR:<n>/<n> ✅  US:<n>/<n> ✅  gaps: none)
   ✅ tasks     tasks.md          (tasks:<n>, parallel:<n>)        [warnings: <n>]
   ✅ trace     trace-matrix.md   (Hop1:<n>/<n> Hop2:<n>/<n> Hop3:<n>/<n>  critical:<n>)
   ✅ harness   lint: 0 errors · replay: MATCH · cassettes: recorded
   Gate: all passed.   Open clarifications: <list NEEDS CLARIFICATION>
▶ Registered in project planner under epic: <category>
▶ Next: /sdd-implement <slug>   (or the War Room for role-based runs)
▶ After implement + tests: /sdd-behavior-audit <slug>  (gap check before sign-off)
▶ /ws-harness-scan  — full harness health picture across all features
```
