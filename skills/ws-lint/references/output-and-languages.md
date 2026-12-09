## §1 Output format example

```
### Rust [FAIL]
- fmt: OK  (cargo fmt --all -- --check)
- lint: FAIL  (cargo clippy --all -- -D warnings)
    <first lines of tool output>
```

## §2 Language detection table

| Manifest | Format check | Lint |
|---|---|---|
| `Cargo.toml` | `cargo fmt --all -- --check` | `cargo clippy --all -- -D warnings` (`--no-default-features` on macOS) |
| `package.json` | `npm run format:check` if that script exists, else `npx prettier --check .` | `npm run lint` if it exists, else `npx eslint .` |
| `pyproject.toml` / `setup.py` | `ruff format --check .` (else `black --check .`) | `ruff check .` (else `flake8 .`) |
| `go.mod` | `gofmt -l .` (any output = fail) | `golangci-lint run` |
| `flake.nix` / `*.nix` | `nixfmt --check .` (else `alejandra --check .`) | `statix check .` |
| `deno.json` | `deno fmt --check` | `deno lint` |
