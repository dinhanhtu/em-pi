## §1 Documentation Templates

### README.md
- Project title and one-line description
- Features (bullet list of key capabilities)
- Prerequisites (Node.js, tools, API keys)
- Installation (step-by-step commands)
- Quick Start (minimal working example)
- Usage (common commands and workflows)
- Configuration (environment variables, config files)
- Links to other docs (API, ARCHITECTURE, CONTRIBUTING)

### API.md
- Overview of API design (REST, MCP, GraphQL, etc.)
- Available endpoints/tools/functions organized by category
- For each endpoint:
  - Method and path (or function signature)
  - Description and purpose
  - Parameters (name, type, required/optional, description)
  - Return value (type, structure, examples)
  - Example requests/responses (code blocks with proper language hints)
  - Error handling (status codes, error formats)

### ARCHITECTURE.md
- System overview (high-level purpose and components)
- Technology stack (runtime, frameworks, databases, protocols)
- Core components (list major modules with purpose and key files)
- Data flow (describe how requests flow through the system)
- File structure (annotated directory tree with explanations)
- Key design decisions (why certain technologies/patterns were chosen)
- Integration points (external services, APIs, databases)

### CONTRIBUTING.md
- Development setup (clone, install, environment)
- Project workflows (refer to SDD pipeline)
- Code style and conventions (reference constitution)
- Testing guidelines (how to run tests, coverage expectations)
- PR process (branch naming, commit messages, review flow)
- Issue reporting (bug reports, feature requests)
- Contact/support information
