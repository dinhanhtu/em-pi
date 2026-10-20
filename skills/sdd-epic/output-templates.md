# Output Templates

Formatted output blocks for each reporting phase of the epic pipeline run.

## Scope Summary (Phase 1.4)

```
🗺  SDD EPIC: <epic-name> (id: <id>)
   Pipeline queue  (<N> features):
     • <slug-1>  [todo]
     • <slug-2>  [planned]
     …
   Skipping (<M> features already done/in-progress):
     • <slug-A>  [done]
     …

   Estimates:
     Tokens:         ~<N×120>k tokens  (range: N×80k – N×150k)
     Pipeline time:  ~<N×15> min  (15 min/feature — AI spec → plan → testcases → tasks)
     Human time:     ~<N×10> min  (10 min/feature — spec review, plan review, task review + gates)
```

## Gate Failure Block (Phase 3.3)

```
⛔ BLOCKED: <slug>
   Gate: <phase>
   Errors: <summary>

   Options:
   [s] Skip this feature and continue the epic run
   [a] Abort the entire epic run
```

## Roll-Up Report (Phase 4)

```
📋 EPIC RUN COMPLETE: <epic-name>

   ✅ Advanced (<N> features):
      • <slug>  — spec + plan + testcases + tasks
      …

   ⛔ Blocked (<N> features):
      • <slug>  — <gate phase>: <error summary>
      …

   ⏭  Skipped (<N> features):
      • <slug>  — [done/in-progress/reconcile-updated]
      …

   Open clarifications:
      • <slug>: <[NEEDS CLARIFICATION] item>
      …

   Token estimate:  ~<total>k tokens used
   Est pipeline time:  ~<N×15> min total
   Est human time:     ~<N×10> min total

   Next: /sdd-implement <slug>  (or War Room for role-based runs)
```
