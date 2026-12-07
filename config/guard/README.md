# Command guards

Two open-source guards sit in front of every shell command an agent runs. Neither is a sandbox: both read the command text, and
cc-safety-net's own docs list encoding tricks that get past it. They catch the mistakes, not a determined attacker.

| Guard | Fork (pinned) | Good at |
|---|---|---|
| [dcg](https://github.com/Dicklesworthstone/destructive_command_guard) (Rust) | `travisdinh/destructive_command_guard` | `rm -rf` in any spelling, `python rmtree`, remote `ssh … rm`, git history rewrites, databases, kubernetes, containers. License: MIT plus a rider that grants nothing to OpenAI or Anthropic; a public fork must keep it. |
| [cc-safety-net](https://github.com/kenryu42/cc-safety-net) (TypeScript, MIT) | `travisdinh/cc-safety-net` | reads of `~/.ssh`, `.env`; parses wrappers (`sh -c`, `xargs`, `eval`) |

They overlap and each misses things the other catches, so a command is stopped if either stops it.

**What dcg is set to stop** (`dcg.toml`): removing files (`rm`, `find -delete`, `shred`, `python rmtree`; `rm -rf` of home or root is denied), destructive SQL (`database.*`), removing over ssh or rsync `--delete` (`remote.ssh`, `remote.rsync`), and wiping a device (`dd`, `mkfs`). Git, containers, kubernetes, cloud, package managers, secrets, scp and permissions are off, so they no longer ask. `core.git` cannot be switched off, so each of its rules is set to `log` (allowed, noted in dcg's log); a dcg release that adds a git rule asks until it is added to `dcg.toml`. A rule value of `allow` is invalid in dcg's config and makes it refuse every command, so use `log`. The wording above in this table lists what dcg *can* catch, not what is on.

## Where each guard runs

| Agent | How |
|---|---|
| omp | `extensions/em-safety.ts`: loads cc-safety-net's Pi extension from the fork and calls dcg for every `bash` call. A dcg *ask* becomes a confirmation (answerable from the phone); with nobody to ask it blocks. The command tools of ai-hub and em (`ssh_run`, `tmux_run`, `podman_exec`, `container_exec`) are checked the same way. |
| Claude Code | `PreToolUse` hooks in `~/.claude/settings.json`: `bun scripts/dcg-hook.ts` (dcg plus the shared carve-outs, below) and `cc-safety-net hook --coding-cli` |
| agy | `~/.gemini/config/hooks.json`: `bun scripts/dcg-hook.ts` and `cc-safety-net hook --agy-cli` |
| OpenCode | `~/.config/opencode/plugins/dcg-guard.js` (`dcg install --opencode`) |
| em MCP server | `rust-core/src/mcp/tools/guard.rs`, called by `ssh_run` and `container_exec`; refuses anything dcg does not allow |
| ai-hub MCP server | not changed: its source is not on this machine and it is built by Nix. Covered at the agent instead (omp, row one). |

Not covered: Codex (not used here; `dcg doctor` reports it) and the Pi-family dcg extension that `dcg doctor` looks for: omp uses our own bridge instead.

**One set of allow rules.** What dcg is let to wave through (a script it cannot verify at all, such as `zsh -c "$(cat file)"` or a heredoc it cannot parse, unless a piece it can read is a real hit; a `cat > file <<'EOF'` text, a plain `node -e`, an `rm` inside the working folder, an `rm` in an isolated `podman run`) lives in `extensions/guard-*.ts` and is used by omp directly and by `scripts/dcg-hook.ts` for Claude Code and agy. The script runs the real `dcg` hook first and returns its answer untouched; it only turns an ask or deny into allow when those shared rules say so, and any error or unreadable payload leaves dcg's answer standing. Its entry replaces the plain `dcg` entry in both configs, so `dcg doctor` reports "hook wiring NOT REGISTERED" for Claude Code. Do not run `dcg install` to fix that: it would add a second `dcg` hook that asks again. `em-safety.ts` adds nothing of its own: force-push and `--no-verify` are not checked.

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
- Removing files inside the folder the agent was started in is not asked about (`extensions/guard-rm.ts`): one plain `rm` or `unlink`
  whose every path is below the working folder, not `.git`, `.ssh`, `.gnupg`, `.aws` or `.env*`, not a system folder, and not through
  a symlink out. Pipes, `&&`, variables, `~`, `sudo` and globs that could match dotfiles still go to dcg. A path outside the folder
  is still stopped (cc-safety-net blocks it before dcg is asked).
- `allow-commands.txt`: exact commands allowed without asking (`rm -rf node_modules`, `dist`, `build`, `.next`, `target`).
- To let one command through once: run it yourself, or `dcg allow-once <code>` from the block message.

## Updating

`git -C ~/Develop/guards/<repo> fetch upstream && git merge upstream/main`, rebuild cc-safety-net, and swap the dcg binary
after checking its checksum. Run `config/guard/verify.sh` afterwards.

## Sandbox (nono)

The text guards read commands; [nono](https://github.com/nolabs-ai/nono) (Apache-2.0, Landlock) limits what any process the agent
starts can touch, whatever the command looks like. It is **opt-in**: nothing is wrapped unless you start the agent with `em-sandbox`.

```sh
nix build nixpkgs#nono -o ~/.local/share/em-guard/nono-result && ln -sf ~/.local/share/em-guard/nono-result/bin/nono ~/.local/bin/nono
config/guard/nono/install.sh     # links the profiles and the em-sandbox wrapper

em-sandbox omp                   # also: em-sandbox claude, em-sandbox agy; the profile follows the command name
em-sandbox --audit omp           # same sandbox, then lists every path the sandbox refused
em-sandbox --denied [N]          # hosts the allowlist refused in the last N audit sessions
```

Landlock has no log-only mode, so "audit" means the profile is enforced and the refusals are listed for you to widen it.
`nono audit list` shows the recorded sessions.

| Profile | For | Adds to `em-agent` |
|---|---|---|
| `em-agent` | omp, anything else | base policy below |
| `em-claude` | Claude Code | `~/.claude` (writable, holds its login), Anthropic hosts |
| `em-agy` | agy | `~/.gemini` (holds its login), `~/.agy-powerline`, `/dev/pts`, `*.googleapis.com` |

`em-agent.json`:

- **Writes:** the working directory, `/tmp`, and agent state (`~/.omp`, `~/.pi`, `~/.agents`, `~/.cache`, `~/.bun`, `~/.npm`, `~/.em-sdd`, `~/.cc-safety-net`, em config).
  Everything else is read-only or unreachable, so `touch ~/Develop/other-repo/x` fails.
- **Reads:** system paths, the nix store, `~/Develop`, git and gh config.
- **Credentials:** `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.docker`, `~/.kube`, `~/.config/gcloud`, `.npmrc` and similar are denied, and so is `ai-hub`'s `secrets.env`.
- **Network:** a host allowlist enforced by nono's proxy: nono's `developer` set (LLM APIs, package registries, GitHub, GitLab) plus Bedrock, context7, composio, figma and `*.vinova.sg`. Loopback ports 1024-65535 stay open for local servers. Nothing else connects, including by raw TCP to a high port. Add a host to `network.allow_domain` of the profile when `em-sandbox --denied` shows a legitimate one.
- **Git:** ssh cannot go through the proxy, so `em-sandbox` rewrites `git@koufu:` to `https://github.com/` and authenticates with `gh auth git-credential`. The ssh key is not readable in the sandbox. The remaining exposure is the gh token in `~/.config/gh`.
- **Mobile:** `nono run` keeps the agent on its own pty, so tmux reports `nono`; `mobile/tmux.ts` looks through it to the agent.
- **Claude Code:** it needs `CLAUDE_CODE_DISABLE_AGENT_VIEW=1` (agent view runs sessions in a daemon outside the sandbox) and `CLAUDE_CONFIG_DIR=~/.claude` (it rewrites `~/.claude.json` through temp files in `$HOME`); `em-sandbox` sets both and seeds `~/.claude/.claude.json` from `~/.claude.json` once. Project MCP servers need approving again inside the sandbox.
- **agy:** its own terminal sandbox cannot start inside nono, so every command first fails with `fork/exec agy: permission denied` and agy retries it unsandboxed (asking you in interactive mode). nono still enforces the profile on the retry.
- **Not supported:** podman. It needs `/proc` and the shared lock files, and a sandboxed podman rewrote `pause.pid` of the real one when tried. Run containers outside the sandbox. ai-hub's ssh and sql tools lose their credentials file too.

`tests/nono-profile.test.ts` checks the policy with `nono why`; it skips when nono is absent.
