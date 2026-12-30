# Name a run, from the native Console

Backlog row TE in `mobile-next-features.md`.

`android/README.md` listed labels as not carried over from the Console. The web's run menu names a run (`POST .../console/<run>/label {label}`:
one line, 80 characters at most, an empty name removes it) and shows the name beside the command. The native run card now has Label
(Rename once named) that opens a one-line box limited to 80 characters; the saved name shows above the command, and "Remove name" clears it.

Still on the dashboard: the terminal view, share links and uploads.

Scope: `ConsoleLabel`, `ConsoleLogic` (`Run.label`, `labelBody`, `MAX_LABEL`), `ConsoleRunCard`, `ConsoleActions`, `ConsoleLogicTest`.
