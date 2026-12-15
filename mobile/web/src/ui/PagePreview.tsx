import { useState } from "react";

/** A diagram page archify wrote, running as its own document. Scripts only: with no same-origin, the page cannot reach this app's token, cookies or API. */
export function PagePreview({ html, title }: { html: string; title: string }) {
  // A CSS overlay rather than requestFullscreen, which iOS Safari does not offer for an iframe.
  const [full, setFull] = useState(false);
  return (
    <div className={full ? "page-frame page-full" : "page-frame"}>
      <button className="page-expand" data-track={full ? "Close the full-screen diagram" : "Open the diagram full screen"} onClick={() => setFull(!full)}>
        {full ? "Close" : "Full screen"}
      </button>
      <iframe title={title} sandbox="allow-scripts allow-downloads" srcDoc={html} />
    </div>
  );
}
