# Native Android: Run under a code block in a pane's reply

## Problem
The web's reply shows *Run* beside *Copy code* under a code block: it opens that pane's Console with the command in the input line, to read and edit before pressing Run. The native pane page showed only *Copy code*, so a command from an agent's reply meant copying it and opening the Console by hand to paste it.

## Goal
A code block in a pane's own reply carries a *Run* button; it opens the pane's Console over the pane with the command in its input line. Nothing runs until Run is pressed there.

## Scope
- `ConsoleDraft` (new): the hand-off (`consoleDraft.ts`'s twin), plus the open pane page's way to reach its Console.
- `PaneScreen` registers and releases that way; `PaneReplyRender` adds the button only for a reply on a pane page (not a doc, a routine's output or a list card, as on the web); `ConsoleScreen.open` takes the waiting command.
- Test: `ConsoleDraftTest`.

## Constraints
No new dependency; no change to the web or server.
