## §2 — AI-Runner Policy (account safety)

Automating a subscription-logged-in CLI can breach the vendor's terms and get the account locked,
so `em` enforces this in code (`rust-core/src/ai_policy.rs`):

- Nothing runs unless `EM_ALLOW_AI_RUNNERS=1` is set in the environment. Without it the run fails at once.
- Only API-key runners run: `claude` with `ANTHROPIC_API_KEY` (or a gateway token / `LITELLM_MASTER_KEY`),
  `api-gateway`/`local`, `api-gemini`. `CLAUDE_CODE_OAUTH_TOKEN` is never forwarded.
- `agy`, `opencode`, `codex`, `pi` and `gemini` are refused outright.
