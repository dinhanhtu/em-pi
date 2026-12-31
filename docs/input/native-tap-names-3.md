# Name the native buttons that carry an arrow in the usage log

The week's tap ranking has `Button` 142 times, 63 of them on the Explorer screen. A button whose text starts or ends with a chevron or triangle (`‹ Back`, `More ▾`, `Changed 3 ▴`) failed the plain-words test, so the log fell back to the class name and the Explorer's walk (folder, file, back) could not be read.

## Change

- `UsageLogic.tapLabel` drops chevrons, arrows and triangles at either end of a button's text before the plain-words test; a text that is data (a path) still reads as `Button`.
- The Explorer's `Sort: <order>` button is named `Sort`, since what follows the colon is the current order.
- No behaviour of the app changes.
- Next pass: if `Button` still ranks high, find the screen it comes from in the per-view split and name the control that is missing.
