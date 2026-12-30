# Attach a file and pick a recent one, in the native Console

Backlog row TG in `mobile-next-features.md`.

`android/README.md` listed uploads as not carried over from the Console. The web's command box has a *+* menu with *Attach a file*
(`POST <console>/upload?name=` with the raw file, up to 50 MB, any kind; the answer is `{path}`) and *Recent* (`GET <console>/recent` ->
`{files:[{path, mtime, size}]}`, relative to the folder, newest first). Either puts a path in the command at the caret, with a space on a
side that would otherwise touch a word, and single-quoted when it has anything beyond `\w @ % + = : , . / ~ -` (`shellWord`, `insertAt`).

The native key row under the command box now has Attach and Recent. Attach opens the system picker with no type filter (a message box only
offers the kinds the agent reads; a command may take any file), sends each pick and inserts its path as it arrives; a file over 50 MB is
refused before it is read. Recent lists the folder's files with size and age and closes on a tap.

Still on the dashboard: the terminal view.

Scope: `ConsoleFiles`, `ConsoleRecent`, `ConsoleKeys`, `ConsoleBox`, `ConsoleScreen` (wording), `ComposePicker.startAny`, `ConsoleFilesTest`.
