import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs";
mermaid.initialize({{mermaid_config}});

// One bad diagram must not blank the page: show its source instead.
for (const el of document.querySelectorAll("pre.mermaid")) {
  const src = el.textContent;
  try { await mermaid.run({ nodes: [el] }); }
  catch (e) { el.outerHTML = '<pre class="mm-error">Diagram failed: ' + String(e.message || e).replace(/</g, "&lt;") + "\n\n" + src.replace(/</g, "&lt;") + "</pre>"; }
}
