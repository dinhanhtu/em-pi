# "Send to pane" under a routine question on the native Inbox

## Problem

An open question in the web Inbox has a "Send to pane" button: it forwards the question's title and body to a live agent pane, for the question whose answer is a conversation rather than one of the offered choices. The native Inbox card (and the same card in the steward's sheet) has no such button, so on the phone the only way to do it was to copy the text by hand or open the dashboard.

## Goal

The same button on the native question card, doing what the web's does.

## Scope

- An open question shows "Send to pane". It lists the panes that have an agent in them (plain shells left out), those whose title or folder names a word of the question (three letters or more) first, then by title. A tap posts the title and body (cut at 4000 characters) to `POST /api/panes/:id/reply` and says "Sent to @name." or the server's refusal.
- Closed questions do not show it. With no agent pane running the list says so.
- The list is the Inbox's own pane read (already made while a question is open) and the steward's; no new request.

## Constraints

- No server change.
- The choices are rebuilt only when the offered panes change, so a refresh does not replace a button under a finger.
- Not run on a real phone: the ranking and the text are unit-tested (`GateSendLogicTest`); the view is compiled and linted.
