# Contract: EPI-PCN-CT-008 — em-pi /pcnode/* proxy mapping

**Contract ID**: `EPI-PCN-CT-008` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[EPI-PCN-FR-012, FR-013, FR-014]` · US `[US4]`

## Operation
- **Summary**: the dashboard forwards its PC tab to the sidecar.
- **Endpoint**: `handlePcnode(req: Request, url: URL, token: string): Promise<Response | null>` in `mobile/pcnode-routes.ts`, mounted in `route-chain.ts` after the dashboard's own auth, before the 404 fallback.

## Request
| Location | Name | Notes |
|---|---|---|
| path | `/pcnode`, `/pcnode/`, `/pcnode/panel.js`, `/pcnode/screen.png`, `/pcnode/api/{state,volume,brightness,display,mic,camera}` | unknown subpaths pass through to pcnode (its 404 is fine) |
| header | `authorization` | replaced by `Bearer ${EM_PCNODE_TOKEN}` on the upstream call |

Body/method/content-type pass through unchanged. `/pcnode/health` maps to the
sidecar health (no auth needed upstream, but still behind dashboard login).

## Response
Sidecar status/headers/body copied verbatim, except:
- upstream fetch throws (sidecar down) → `502 { "error": "pcnode not reachable at <url>" }`.
- `EM_PCNODE_URL` unset → handler never mounted; no `/pcnode` routes exist.

## Load & Limits
- Single user; no rate limit beyond the dashboard's.
- Mic/camera responses up to ~2 MB; streamed through, not buffered twice.
