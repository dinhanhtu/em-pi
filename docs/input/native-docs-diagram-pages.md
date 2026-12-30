# Open archify diagram pages in the native Docs tab

Status: built (S lane, one responsibility: run a diagram page in the app).

`android/README.md` said diagram pages "stay on the dashboard": the native Git > Docs tab counted the `*.html` pages archify
wrote and told you to open the dashboard. The server already lists them (`GET .../git/docs`, only html that carries archify's
`generator` meta tag) and reads one whole (`.../git/doc?path=`, refused over 8 MB).

- Docs lists a page with the Markdown files (the filter covers both). A Markdown link to a page opens it.
- A page runs in a WebView (`GitPagePreview`) with scripts on and nothing else: no bridge into the app, no file or content
  access, no network, no storage, and no navigation, so it cannot reach the token or the API (the web iframe is
  `sandbox="allow-scripts allow-downloads"`).
- It is 65% of the screen high, pans and pinch-zooms inside itself, and **Full screen** moves the same view into a dialog.
- Leaving the page stops it (`WebView.destroy`).
- Limit: the app reads an answer up to 4 MB, so a page whose text is larger than that says "The answer is too large."
