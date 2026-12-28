# Name the native pane page's text taps in the usage log

The week's log has one rage row from the phone, `TextView` (2026-12-28 07:49Z): four taps in 11 seconds on the native pane page, three of them within one second, with a name that says nothing.
`UsageLogic.tapLabel` falls back to the view's class when a clickable view has no name, description or short label, and a reply's prose is exactly that: `PaneReplyRender` makes every paragraph clickable.
On the pane's reply card a tap folds the reply; in the transcript a tap on a message does nothing.
The two read the same in the log, so it cannot say whether the person hit a dead message or a fold that did not seem to work.

## Change

- A reply's prose is named "Fold the reply" on the reply card and "Message text" in the transcript; a callout's title is "Fold a callout".
- No behaviour changes. If "Message text" shows up as rage, people expect a tap on a message to do something and the next pass decides what.
