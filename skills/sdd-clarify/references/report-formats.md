# Clarify Report Formats

## §1 — Step 4b Lightweight format (⚠️ CLARIFY)

```
⚠️ CLARIFY: {N} item(s) need confirmation before spec can be written

[A] Visual observation from {source}:
    I see: {what you observe}
    I would interpret this as: {behavioral rule}
    → Is this correct? If not, what is the correct behavior?

[B] Ambiguous requirement in {source}, section {X}:
    The text says: "{quote}"
    This could mean: (1) {interpretation A} or (2) {interpretation B}
    → Which is correct?

[C] Architecture decision not found in inputs:
    {decision that needs to be made}
    → What is the chosen approach?

[E] Other — {describe the question or undecided item}:
    → Your answer:

Once answered, re-run /sdd-clarify or proceed directly to /sdd-specify with answers in hand.
```

## §2 — Step 5 PASS block (all items resolved)

```
✅ CLARIFY PASSED — all {N} items resolved
   Audit trail: specs/{slug}/clarifications-resolved.md
▶ Next: /sdd-specify {slug}
   (the spec should be authored using the resolved answers as ground truth)
```

## §3 — Step 4a All Clear (0 items)

```
✅ CLARIFY PASSED — no open decisions or unconfirmed observations
   All inputs are sufficiently clear to proceed to spec authoring.
▶ Next: /sdd-specify {slug}
```
