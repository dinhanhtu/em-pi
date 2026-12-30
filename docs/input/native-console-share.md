# Share a run's output, from the native Console

Backlog row TF in `mobile-next-features.md`.

`android/README.md` listed share links as not carried over from the Console. The web's run menu makes a public link to a finished run's
output (`POST .../console/<run>/share` -> `{share:{token,expires}}`, readable at `/s/<token>` for an hour without signing in, `DELETE` to revoke;
the run list carries `share` while a link is live). The native run card now has Share for a finished run that printed something: a warning
first (anyone can read it, check for secrets), then the link is made. While a link is live the card says how many minutes are left and has
Copy link, Send… (the system share sheet) and Revoke link. The link is the address from `GET /api/public-url` plus `/s/<token>`, so it is the
one meant for people outside, not the tailnet address this phone happens to use.

Still on the dashboard: the terminal view and uploads.

Scope: `ConsoleShare`, `ConsoleLogic` (`Run.shareToken`, `Run.shareExpires`), `ConsoleRunCard`, `ConsoleActions`, `ConsoleScreen` (wording), `ConsoleShareTest`.
