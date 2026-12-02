# Implementing a command in the em repo

## Files

| Step | File |
|---|---|
| Logic + tests | `rust-core/src/<name>/mod.rs`, `rust-core/src/<name>/tests.rs` (`#[cfg(test)] mod tests;`); `pub mod <name>;` in `rust-core/src/lib.rs` |
| Printer | `rust-cli/src/commands/<name>.rs`; `pub mod <name>;` in `rust-cli/src/commands/mod.rs` |
| CLI shape | variant in the matching group enum (`SkillCmd`, `OpsCmd`, `QualityCmd`, …) in `rust-cli/src/cli/group_*.rs` and, for subcommand groups, an `…Action` enum in that file or a topic file under `rust-cli/src/cli/`; both re-exported by `cli/mod.rs` |
| Dispatch | match arm in the same group's `rust-cli/src/dispatch/<group>.rs`; add a new `…Action` to its `use crate::cli::{…}` list |

Subcommand examples: `CheckAction`, `WorktreeAction`, `ReleaseAction`. Wrapper examples:
`commands/export_tests.rs`, `commands/check.rs`. Exit code that survives anyhow:
`std::process::exit(1)` after printing.

`tempfile` is already a dependency for tests. No `toml`/`toml_edit` in `rust-core`: edit manifests
line-locally with section tracking, and refuse files it cannot handle.

## Formatting

`rustfmt --edition 2024 <only the files you touched>`. rustfmt on `main.rs` or `cli/mod.rs` follows
`mod` declarations and can reorder `rust-cli/src/commands/mod.rs`. Check `git diff` on it; if it only
reordered, restore it (`git checkout`) and re-add your single `pub mod` line. Never blanket-checkout
it before looking, or your own `pub mod` lines go too.

## Build and lint chain (slow machine, ~5–10 min)

Write `/tmp/chain.sh` and run it detached; never poll.

```bash
cd <em repo>; unset PROJECT_ROOT
export CAP_MAX=10G CAP_HIGH=8G CAP_SWAP=2G
capped cargo clippy --all -- -D warnings > /tmp/k1.out 2>&1; echo "CLIPPY $?" >> /tmp/k1.out
capped cargo test -p rust-core --lib -- <module>:: > /tmp/k2.out 2>&1; echo "TEST $?" >> /tmp/k2.out
capped cargo build -p rust-cli > /tmp/k3.out 2>&1; echo "BUILD $?" >> /tmp/k3.out; echo EXIT >> /tmp/k3.out
```
`setsid nohup bash /tmp/chain.sh > /tmp/chain.log 2>&1 < /dev/null &`, then wait on
`until grep -q EXIT /tmp/k3.out; do sleep 15; done`. Run `pkill sccache` afterwards.

Run the binary with `unset PROJECT_ROOT` and
`LD_LIBRARY_PATH=/nix/store/1xw5xccqqh1xw3mvd70hyil6x418wxcm-gcc-14.3.0-lib/lib target/debug/em …`.

Pre-existing, not yours: `cargo clippy --all-targets` errors in test code, workspace test failures
in `cli_init`/`cli_report`/`figma_contract`/`testcases_contract`. Mention, do not fix.

## Mirrors and commit

1. Edit skills only under `.claude/skills/`; never hand-edit `.gemini/`, `.cursor/`, `.opencode/`,
   `rust-core/src/assets/templates/`.
2. `em sync-skills --pi /home/travis/Develop/em-pi/skills` (also writes `~/.gemini/…` and
   `~/.config/opencode/skills`), then `cargo build -p rust-cli`.
3. em: commit 1 = code + `.claude/skills`; commit 2 = mirror sync. Use the eval `commit` namespace;
   if it mis-tracks, `git add <explicit paths>` is safe when the tree holds only your edits.
4. em-pi: `git add skills/<changed folders>` explicitly. Never `git add -A` there: it would take the
   `extensions/omp-statusline-titanium` submodule pointer and an untracked `__pycache__/`.
5. Push only on request.
