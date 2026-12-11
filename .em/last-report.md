Built Open now filter, Clear filters, and Escape clear on Open a project.
Before, folders with live panes were marked only as text and filters had no reset.
Now you can show only active projects, see matching counts, and reset everything in one tap.
After the last edit, project tests (16), typecheck, mobile build, and lint passed.
Browser checks at 320x640 and 390x700 passed with mocked projects and no overflow.
Did not test against live tmux projects or on a real phone.
Ready for your review before committing and pushing.
"Ask omp which account" no longer says "omp did not answer" when omp is only busy.
Before, tapping it while omp worked quietly on a long step ended in an error, and a
later tap succeeded; the log showed this happening to you twice in one minute.
Now the tap waits silently while omp finishes and then shows the account, with no
error and no extra tap: omp's own "cannot pin while streaming" reply is read as
"busy, wait", which the button already knows how to wait out.
Checks after my last edit: the full typecheck for all three app parts, and 22 tests
for account detection - all passed. The exact omp reply was confirmed against a real
throwaway omp pane, since deleted.
Not tried on a real phone. Nothing committed; restarting the mobile service serves
this, but the tree also holds another agent's unfinished work a restart would serve.
