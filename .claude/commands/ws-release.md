---
name: ws-release
description: Package compiled binaries (Linux, Windows, macOS) from target/ and upload them to a GitHub release using the GitHub CLI (gh)
---

# Release Workflow — GitHub Release Asset Upload

This skill packages local cross-compiled binaries from the `target/` directory and uploads them as release assets using the GitHub CLI (`gh`).

## Invariants

* **Target Binaries**:
  * Linux: `target/release/em`
  * Windows: `target/x86_64-pc-windows-gnu/release/em.exe` (with `install.ps1` and `install.bat`)
  * macOS ARM64: `target/aarch64-apple-darwin/release/em`
* **Format**:
  * Unix targets (Linux, macOS) must be tarballed (`.tar.gz`) to preserve file execute permissions.
  * Windows targets must be zipped (`.zip`) containing the binary and auxiliary installation scripts.
* **Release Tool**: GitHub CLI (`gh release create` targeting the public repo `travisdinh/ai-w-releases`).

## Step-by-step Execution

### 1. Verify Binaries
Ensure the release binaries exist in the expected paths:
* Linux: `target/release/em`
* Windows: `target/x86_64-pc-windows-gnu/release/em.exe`
* macOS ARM64: `target/aarch64-apple-darwin/release/em`

### 2. Archive Assets
Compress the built artifacts to reduce size and package helper scripts:

* **Linux**:
  ```bash
  tar -czf aiw-linux-x64.tar.gz -C target/release em
  ```
* **macOS (ARM64)**:
  ```bash
  tar -czf aiw-macos-arm64.tar.gz -C target/aarch64-apple-darwin/release em
  ```
* **Windows (x64)**:
  Since standard `zip` might not be preinstalled on NixOS, use `nix-shell` or Python:
  ```bash
  nix-shell -p zip --run "zip -j aiw-windows-x64.zip target/x86_64-pc-windows-gnu/release/em.exe install.ps1 install.bat"
  ```

### 3. Verify GitHub Auth
Before attempting to publish, check that the CLI is authenticated:
```bash
gh auth status
```

### 4. Create Release & Upload
Run `gh release create` to tag, release, and upload all three archive files to the public repository `travisdinh/ai-w-releases`:
```bash
gh release create <tag_version> aiw-linux-x64.tar.gz aiw-macos-arm64.tar.gz aiw-windows-x64.zip -R travisdinh/ai-w-releases --title "<tag_version>" --notes "Release <tag_version>"
```
*(Optionally include `--draft` or `--prerelease` as needed).*

### 5. Cleanup
Remove the temporary archive files from the workspace root:
```bash
rm aiw-linux-x64.tar.gz aiw-macos-arm64.tar.gz aiw-windows-x64.zip
```
