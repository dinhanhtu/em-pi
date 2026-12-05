# Command guards

Two open-source guards sit in front of every shell command an agent runs. Neither is a sandbox: both read the command text, and
cc-safety-net's own docs list encoding tricks that get past it. They catch the mistakes, not a determined attacker.

| Guard | Fork (pinned) | Good at |
|---|---|---|
| [dcg](https://github.com/Dicklesworthstone/destructive_command_guard) (Rust) | `travisdinh/destructive_command_guard` | `rm -rf` in any spelling, `python rmtree`, remote `ssh … rm`, git history rewrites, databases, kubernetes, containers. License: MIT plus a rider that grants nothing to OpenAI or Anthropic; a public fork must keep it. |
| [cc-safety-net](https://github.com/kenryu42/cc-safety-net) (TypeScript, MIT) | `travisdinh/cc-safety-net` | reads of `~/.ssh`, `.env`; parses wrappers (`sh -c`, `xargs`, `eval`) |

They overlap and each misses things the other catches, so a command is stopped if either stops it.

## Where each guard runs

| Agent | How |
|---|---|
| omp | `extensions/em-safety.ts`: loads cc-safety-net's Pi extension from the fork and calls dcg for every `bash` call. A dcg *ask* becomes a confirmation (answerable from the phone); with nobody to ask it blocks. The command tools of ai-hub and em (`ssh_run`, `tmux_run`, `podman_exec`, `container_exec`) are checked the same way. |
| Claude Code | `PreToolUse` hooks in `~/.claude/settings.json`: `dcg` and `cc-safety-net hook --coding-cli` |
| agy | `~/.gemini/config/hooks.json`: `dcg` and `cc-safety-net hook --agy-cli` |
| OpenCode | `~/.config/opencode/plugins/dcg-guard.js` (`dcg install --opencode`) |
| em MCP server | `rust-core/src/mcp/tools/guard.rs`, called by `ssh_run` and `container_exec`; refuses anything dcg does not allow |
| ai-hub MCP server | not changed: its source is not on this machine and it is built by Nix. Covered at the agent instead (omp, row one). |

Not covered: Codex (not used here; `dcg doctor` reports it) and the Pi-family dcg extension that `dcg doctor` looks for: omp uses our own bridge instead.

## Install on a machine

```sh
# dcg: a verified release binary (the fork is the source of record; the release asset is what runs)
gh release download v0.17.2 -R Dicklesworthstone/destructive_command_guard -p 'dcg-x86_64-unknown-linux-musl.tar.xz*'
sha256sum -c dcg-x86_64-unknown-linux-musl.tar.xz.sha256 && tar xf dcg-x86_64-unknown-linux-musl.tar.xz
install dcg-*/dcg ~/.local/bin/dcg

# cc-safety-net from the fork
git clone git@koufu:travisdinh/cc-safety-net.git ~/Develop/guards/cc-safety-net
(cd ~/Develop/guards/cc-safety-net && bun install --frozen-lockfile && bun run build)
ln -sf ~/Develop/guards/cc-safety-net/dist/bin/cc-safety-net.js ~/.local/bin/cc-safety-net

config/guard/install.sh          # links dcg.toml, allowlists routine cleanups
dcg install; dcg install --agy; dcg install --opencode
# then add the cc-safety-net hooks to ~/.claude/settings.json and ~/.gemini/config/hooks.json (see the table above)
config/guard/verify.sh           # feeds commands through the hook protocols; exits 1 on a wrong answer
```

`EM_DCG_BIN` and `EM_CCSN_PI` override the binary and the Pi extension paths.

## Policy (`dcg.toml`)

- Default mode is **ask**: a hard deny stops an agent mid-task on routine work (`podman rm -f` on a dev stack).
  Rules with no routine use (`rm -rf /`, `find / -delete`, `mkfs`, `dd of=/dev/…`) are pinned to **deny**.
- Extra packs: database, kubernetes, cloud, containers, remote ssh/scp/rsync, secrets, GitHub, package managers, chmod.
- `allow-commands.txt`: exact commands allowed without asking (`rm -rf node_modules`, `dist`, `build`, `.next`, `target`).
- To let one command through once: run it yourself, or `dcg allow-once <code>` from the block message.

## Updating

`git -C ~/Develop/guards/<repo> fetch upstream && git merge upstream/main`, rebuild cc-safety-net, and swap the dcg binary
after checking its checksum. Run `config/guard/verify.sh` afterwards.
