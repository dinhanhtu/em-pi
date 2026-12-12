Stop run on a routine card now tells you what the stop actually did: before,
the tap answered with silence, so a stop that had not landed looked like one
that never arrived and you tapped again. Now the card shows em's answer in
plain words — "Stop sent: em asked the check working on this run to kill its
step" (lands when that step ends, can take a while) or "Stopped: em closed
the run." It stays until the run's status really changes, then clears; if em
refuses the stop, its reason shows in red instead of a silent ok. Checks
after my last edit, all passed: typecheck, the routine tests (66), the web
build, and a browser drive where the note appeared and cleared. Not tried on
a phone; nothing committed, as the tree holds another agent's work.
Opening a project from the phone used to fail silently where you tapped: the
reason sat in a line at the top of the list, off-screen unless your row was
near the top, so a failed open looked like a tap that never arrived. Now the
tapped row keeps the reason under its buttons in plain words - a terminal
refusal reads "The workstation's terminal would not open a window. Try again
in a moment, or open the project at the computer." - until your next attempt.
Checks after my last edit, all passed: typecheck, the 78 logic tests (two new),
the web build, and a browser drive where the note appeared on the tapped row,
cleared on retry and moved when another row failed. Not tried on a phone; the
running dashboard needs a restart to serve it. Nothing needs your decision.
Opening a project from the phone sometimes got no usable answer: the tunnel
dropped the reply even after the window had opened, so the phone cried "try
again" over a window that was open, and a second tap opened a second window.
Now the tapped row says "Checking..." and watches for a few seconds whether
the project shows up as open on the workstation, then says on that row: it
opened and is in Panes now, it did not open so try again, or the dashboard
can't be reached. While it checks, the row's buttons stay off, so no double
window. Checks after my last edit, all passed: 84 logic tests (6 new),
typecheck, the web build, and a headless-browser drive of both outcomes.
Not tried on a phone; the running dashboard needs a restart. Nothing to decide.
A question can die while you read it: the engine expires it past its deadline or answers it itself, but the phone kept offering it with live Approve and Send buttons, so taps went to a question already gone.
Now a question past its deadline shows as expired in the Inbox the moment it is read, and a card whose answer was refused because the question is gone drops its buttons, choices or text box.
In their place it keeps one line: This question expired before your answer reached it, or This question was already answered or withdrawn, so there is nothing left to re-tap.
The Acknowledge-all summary speaks the same words when one of the questions it answers has died.
Checks after my last edit, all passed: the gate tests (84 across six files, with new cases for the expiry and the wording), the type check of all three projects, the web build, and a headless-browser drive of both refusals against a stub server that refuses: each card lost its controls to the one line and kept its title.
A routine's History now remembers how you left it: which runs you had open, and their Flow and Time sections, stay that way on your phone between visits.
A run you never touched still opens by itself when it is the newest, so today's run shows its steps without a tap.
Reading an older run again no longer costs a tap per run and per section; closing the newest run stays closed.
Nothing else on the dashboard changes, and nothing moves between phones: each phone keeps its own memory.
Checks after my last edit, all passed: a headless-browser drive of the Inbox against a stub server (open runs and Flow survived a reload, a History left open loaded its runs at once, no page errors), the type check of all three projects, and the web build.
Not tried on a real phone, and the running dashboard needs a restart before the change shows.
Nothing needs your decision; nothing was committed.
