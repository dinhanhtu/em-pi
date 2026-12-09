# em estimate CLI Commands

## §1 Build workflow commands

```bash
# Print a minimal starting template
em estimate example > my-project-estimate.json

# Validate + show all computed figures (exits 2 on any error)
em estimate calc my-project-estimate.json

# Build XLSX + HTML to docs/backlog/srs/estimates/
em estimate build my-project-estimate.json

# Or specify output directory and formats
em estimate build my-project-estimate.json --out-dir /tmp/estimates --formats xlsx,html
```
