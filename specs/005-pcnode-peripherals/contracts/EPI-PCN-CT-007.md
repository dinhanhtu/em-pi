# Contract: EPI-PCN-CT-007 — panel pages and screen shot

**Contract ID**: `EPI-PCN-CT-007` · **Type**: REST · **Status**: Frozen
**Maps to**: FR `[FR-001, FR-003, FR-004, FR-014, FR-015]` · US `[US1, US4]`

## Operation
- **Summary**: the HTML surface pcnode serves itself.
- **Endpoints**:
  - `GET /` → panel HTML (token-gated; browser page loads without a token
    redirect `303 → /unlock`).
  - `GET /panel.js` → raw JavaScript, `text/javascript` (token-gated).
  - `GET /screen.png` → `image/png` from grim (token-gated).
  - `GET /unlock` → token form (ungated); `POST /unlock` → sets cookie,
    `303 → /`, or re-renders with an error.
  - `GET /health` → `200 "ok"` (ungated).
- All asset and API URLs inside the page are **relative** so the whole tree
  works unchanged under a mount prefix (see CT-008).
