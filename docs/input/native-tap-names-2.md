# Name the native app's unnamed card taps in the usage log

The week's tap ranking has `LinearLayout` 165 times: a clickable card or row with no name, description or text of its own, so the log falls back to the view's class.
It follows the Panes list's own taps (a project row, then a card), so most of them are likely the pane card's header, which opens the pane; the log cannot say, and it is among the app's top taps.
`Message text` also fired as rage 3 times (2026-12-31): a tap on a transcript message does nothing, and the log does not show whether people wanted it to fold, copy or select. The behaviour is left as it is until the taps are counted by name.

## Change

- Named: the pane card's header ("Open the pane from its card"), a pinned message ("Open a pinned message"), a steward desk row ("Open a pane that needs you"), a transcript search hit ("Jump to a search hit"), a project peek link ("Open from the project peek"), an Ask form option ("Choose an answer option") and a Stats table row ("Stats table row").
- No behaviour changes. The names are fixed words, never a pane, file or message.
- Next pass: if `LinearLayout` still shows up, find the card by the name that is missing; if `Message text` is still rage, decide what a tap on a message does.
