# Option B — Pi as em's Agent Backend (RPC mode)

In Option B, `em orchestrate` uses Pi instead of Claude Code to execute SDD features.
em stays the SDLC layer (task tracking, RAG, specs); Pi becomes the execution engine
(LLM routing, session trees, multi-provider support).

## How it works

```
em orchestrate <slug>
  └─ Rust supervisor (supervisor.rs)
       └─ run_pi_rpc()          ← new runner arm in run.rs
            └─ pi --mode rpc --no-extensions [--provider P] [--model M] [--mcp-config .mcp.json]
                 JSONL stdin ──► {"type":"prompt","message":"..."}  (Pi is a server; stdin stays open)
                 JSONL stdout ◄─ {"type":"agent_end","messages":[...]}  (last msg has content[].text)
```

em writes task completions back to lifecycle.db; Pi handles all LLM calls.

## Setup

### 1. Install Pi

```bash
npm install -g @earendil-works/pi-coding-agent
```

### 2. Configure a provider in Pi

Pi needs a provider configured before it can run in --rpc mode.

**Anthropic (simplest):**
```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

**LiteLLM gateway (recommended for teams):**

Add to `~/.pi/agent/models.json`:

```json
{
  "providers": {
    "litellm": {
      "baseUrl": "https://your-litellm-proxy.example.com/v1",
      "api": "openai-completions",
      "apiKey": "sk-your-litellm-master-key",
      "compat": {
        "supportsDeveloperRole": false,
        "supportsReasoningEffort": false
      },
      "models": [
        {
          "id": "claude-sonnet-4-6",
          "name": "Claude Sonnet 4.6 (via LiteLLM)",
          "input": ["text"],
          "contextWindow": 200000,
          "maxTokens": 8192
        }
      ]
    }
  }
}
```

### 3. Configure em to use Pi as the runner

Set the model to `cli-pi` in em's server settings (or via env):

```bash
# One-off via env var
AI_CLI_CMD=pi em orchestrate 045-my-feature

# Or set the model field on the auto-pilot row
# (same setting used by the em dashboard → Settings → Model)
em settings set model cli-pi

# Optional: control which Pi provider/model em uses
export PI_PROVIDER=litellm
export PI_MODEL=claude-sonnet-4-6
```

### 4. (Optional) Point Pi at your project's MCP config

em's `.mcp.json` is automatically passed to Pi via `--mcp-config` if it exists.
This gives Pi access to project-hub, ai-hub, gitnexus, and all other em MCP tools.

```bash
# Override the MCP config path if needed
export PI_MCP_CONFIG=/path/to/custom/.mcp.json
```

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `AI_CLI_CMD=pi` | `claude` | Use Pi as the runner instead of Claude Code |
| `PI_PROVIDER` | (Pi's default) | Pi provider name to pass via `--provider` |
| `PI_MODEL` | (Pi's default) | Model id to pass via `--model` |
| `PI_MCP_CONFIG` | `<project>/.mcp.json` | Path to MCP config file |

## What Pi gains from this setup

- **All em MCP tools** via `.mcp.json` (project-hub, ai-hub, gitnexus, codegraph)
- **SDD skills** from `@em-ai/pi-skills` — same skill set Claude Code uses
- **Session trees** — Pi tracks each feature implementation as a navigable session
- **Multi-provider routing** — swap providers without changing em config

## What em gains

- **15+ LLM providers** via Pi instead of hardcoding Claude/Agy/OpenCode
- **Pi's RPC protocol** — structured JSONL events instead of raw subprocess stdout
- **Mid-session steering** — Pi sessions can be inspected and redirected via Pi TUI
  while em tracks task state in its DB

## Running Pi interactively with MCP access

Pi has no auto-discovery for `.mcp.json` — it must be passed via `--mcp-config` each time.
`em run pi` handles this automatically. For direct `pi` invocations, use a shell wrapper.

### Shell wrapper (recommended)

Run once to install for your shell:

```bash
sh bridge/pi-mcp-wrapper.sh --install
# then: source ~/.zshrc  (or ~/.bashrc)
```

After that, typing `pi` in any project folder with `.mcp.json` automatically passes
`--mcp-config` — no manual flag needed.

Manual alternatives per shell:

```bash
# bash / zsh — add to ~/.bashrc or ~/.zshrc
pi() {
  case "$*" in *--mcp-config*) ;;
    *) [ -f .mcp.json ] && set -- --mcp-config "$(pwd)/.mcp.json" "$@" ;;
  esac
  command pi "$@"
}
```

```fish
# fish — save as ~/.config/fish/functions/pi.fish
function pi
  if not contains -- --mcp-config $argv; and test -f .mcp.json
    command pi --mcp-config (pwd)/.mcp.json $argv
  else
    command pi $argv
  end
end
```

> **Startup warning:** If you run `pi` without the wrapper in an em project, the
> `em-workspace` extension will show a warning with the exact command to use.

## Verifying the integration

```bash
# Smoke test: run Pi in RPC mode and send one prompt (keep stdin open via bash subshell)
(sleep 1; echo '{"type":"prompt","message":"Reply with PONG"}'; sleep 10) \
  | pi --mode rpc --no-session --no-extensions

# Expected output includes:
#   {"type":"response","command":"prompt","success":true}
#   {"type":"agent_end","messages":[...,{"role":"assistant","content":[{"type":"text","text":"PONG"}]},...]}

# Run a real feature via Pi
AI_CLI_CMD=pi PI_PROVIDER=anthropic em orchestrate 045-my-feature

# Check status
em orchestrate --status
```
