---
artifact: spec
feature: 005-pcnode-peripherals
feat_code: PCN
status: draft
spec_version: 1
created: 2026-12-12
updated: 2026-12-12
pipeline_version: 1.0.10
model: alibaba-token-plan/qwen3.8-flash
---
# Feature Specification: pcnode — phone control of PC peripherals

**Feature Branch**: `main` (pcnode repo) + `main` (em-pi seam)

**Feature Code (FEAT)**: `PCN`

**Created**: 2026-12-12

**Status**: Draft (retroactive — sidecar scaffold exists in `~/Develop/pcnode`, uncommitted)

**Input**: User description: "should we make this android app can see hear my pc web, mic, control turn on off screen, volume, also control this mobile like read screen, reply message — build as plug-in or separate project, written in rust or topcoat, start it"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Peek at the PC screen from the phone (Priority: P1)

As the machine's owner, I want to open one page on my phone and see what the
PC desktop currently shows, so that I can check a build, a video, or an agent
without walking to the desk.

**Why this priority**: It is the single most asked capability ("see my pc") and
the cheapest slice that already delivers value on its own.

**Independent Test**: With pcnode running and a valid token, `GET /screen.png`
returns a current PNG of the desktop; the panel page shows it and a Refresh
button plus an "every 3 s" checkbox update it.

**Acceptance Scenarios**:

1. **Given** pcnode is running and authenticated, **When** I open the panel, **Then** a screenshot of the desktop appears within 2 s.
2. **Given** the panel is open and "every 3 s" is checked, **When** something changes on the desktop, **Then** the picture updates within ~3 s without a manual reload.
3. **Given** no token, **When** I request `/screen.png`, **Then** I get a 401 JSON error, not an image.

---

### User Story 2 - Control sound and display from the phone (Priority: P1)

As the machine's owner, I want sliders for output/input volume, mute, screen
brightness, and monitor on/off, so that I can turn the PC's sound down from
across the room or blank a display remotely.

**Why this priority**: "control turn on off screen, volume" was requested in the
same breath as the screen peek; the panel is not useful without them.

**Independent Test**: Moving the volume slider to 40 % changes `wpctl get-volume
@DEFAULT_AUDIO_SINK@`; the mute button toggles `[MUTED]`; the brightness slider
changes `brightnessctl get`; a monitor's "Screen off" blanks it and "Screen on"
restores it.

**Acceptance Scenarios**:

1. **Given** the panel, **When** I drag the output slider and release, **Then** the system volume matches it within 1 s and a toast confirms.
2. **Given** audio is audible, **When** I tap Mute, **Then** output is muted and the button becomes Unmute.
3. **Given** a monitor list, **When** I tap "Screen off" for one monitor, **Then** only that monitor blanks.
4. **Given** an out-of-range value (e.g. volume 250 %), **When** it is sent, **Then** it is clamped, not passed through raw.

---

### User Story 3 - Listen to the room and snap the camera (Priority: P2)

As the machine's owner, I want a "Listen 5 s" button that plays back the PC
microphone and a "Camera" button that shows one webcam frame, so that the phone
can hear and see through the PC on demand.

**Why this priority**: Requested ("hear my pc, mic") but secondary to screen and
controls; recording must be strictly on-demand for privacy.

**Independent Test**: Tapping Listen returns a playable ≤10 s WAV of the default
input; tapping Camera returns one JPEG frame; with no camera device the button
is absent.

**Acceptance Scenarios**:

1. **Given** the panel, **When** I tap "Listen 5 s", **Then** after ~5 s a player appears and plays what the mic heard.
2. **Given** a request for 600 s of audio, **When** it reaches the server, **Then** it is clamped to 10 s.
3. **Given** no webcam present, **When** the panel renders, **Then** no Camera button is shown and the API answers with a clear error.

---

### User Story 4 - Reach it safely through the dashboard (Priority: P1)

As the dashboard user, I want the PC panel as a tab inside the em-pi mobile
dashboard, so that I do not manage a second address, port, or token on the
phone.

**Why this priority**: Without the seam the sidecar is unreachable from the
phone's normal workflow; the phone must never hold the pcnode token.

**Independent Test**: With `EM_PCNODE_URL`/`EM_PCNODE_TOKEN` set on the
dashboard, `/pcnode/` serves the panel and `/pcnode/api/*` proxies with the
bearer injected; without them, no PC tab appears and other routes are
untouched.

**Acceptance Scenarios**:

1. **Given** the dashboard configured for pcnode, **When** a logged-in phone opens the PC tab, **Then** the panel loads and its buttons work through the proxy.
2. **Given** pcnode is stopped, **When** the phone opens the tab, **Then** the tab shows a clear "pcnode not reachable" line and the rest of the dashboard keeps working.
3. **Given** an unauthenticated dashboard visitor, **When** they request `/pcnode/api/state`, **Then** the dashboard's own auth rejects them before pcnode is contacted.
4. **Given** direct (non-proxied) access to pcnode, **When** I submit a wrong token on `/unlock`, **Then** the form re-renders with an error and no cookie is set.

---

### Edge Cases

- pcnode binary missing or mid-rebuild: dashboard proxy returns a 502 with a
  plain sentence; the dashboard itself never crashes or hides other tabs.
- `wpctl`/`brightnessctl`/`hyprctl`/`grim`/`arecord`/`ffmpeg` not installed:
  the affected route answers a JSON error naming the missing command; state
  degrades to zeroes instead of failing the whole snapshot.
- Two sliders dragged at once / rapid taps: last write wins; no queued burst of
  subprocess calls (one command per request, short timeout).
- Device or monitor name containing shell metacharacters: rejected before exec
  (args are passed as argv, never through a shell).
- Screen capture while the session is locked: grim fails; the panel shows the
  error toast, keeps the last good image.
- Cookie/token replay from a stale unlock page: constant-time compare against
  `PCNODE_TOKEN`; changing the env token invalidates all cookies.
- Proxy path collisions: everything lives under `/pcnode/` so no existing
  dashboard route changes behavior.

## Requirements *(mandatory)*

### Functional Requirements

- **EPI-PCN-FR-001**: System MUST serve a single-page control panel (screen,
  sound, display, capture) from the pcnode sidecar at `/`.
- **EPI-PCN-FR-002**: System MUST require a shared token (bearer header or
  unlock cookie, compared in constant time) for every route except `/health`
  and `/unlock`.
- **EPI-PCN-FR-003**: System MUST offer an unlock form that sets an HttpOnly,
  SameSite=Lax, 30-day cookie on a correct token and shows an error otherwise.
- **EPI-PCN-FR-004**: System MUST return a fresh full-desktop PNG on demand
  (`GET /screen.png`) and MUST NOT capture continuously.
- **EPI-PCN-FR-005**: System MUST report and set the default audio output and
  input volume and mute state, clamping percentages to a safe range.
- **EPI-PCN-FR-006**: System MUST report and set screen brightness as a
  percentage.
- **EPI-PCN-FR-007**: System MUST list monitors and turn individual monitors
  (or all) on/off via DPMS.
- **EPI-PCN-FR-008**: System MUST record the default microphone only on
  request, for a caller-chosen length clamped to 1–10 s, returning WAV audio.
- **EPI-PCN-FR-009**: System MUST capture one camera frame on request and
  report honestly when no camera exists.
- **EPI-PCN-FR-010**: System MUST bind to loopback unless the operator
  explicitly overrides the host.
- **EPI-PCN-FR-011**: System MUST validate every device/monitor/action name
  before invoking an external command, and pass arguments as argv only.
- **EPI-PCN-FR-012**: The em-pi dashboard MUST proxy `/pcnode/*` to the
  sidecar, injecting the bearer token server-side, behind its own login gate.
- **EPI-PCN-FR-013**: The dashboard MUST show the PC tab only when pcnode is
  configured (`EM_PCNODE_URL`), and MUST keep serving all other routes when
  the sidecar is unreachable.
- **EPI-PCN-FR-014**: The panel MUST work identically served directly and
  under the `/pcnode/` prefix (relative asset and API URLs).
- **EPI-PCN-FR-015**: System MUST expose an unauthenticated `GET /health`
  liveness answer so "not installed" is distinguishable from "bad token".

### Key Entities

- **Snapshot**: current sink/source volume+mute, brightness value/max/pct,
  monitor list (name, disabled), camera presence — what the panel renders and
  the dashboard reads.
- **VolumeIn / BrightIn / DisplayIn / MicIn**: the small JSON request bodies
  of the control endpoints.
- **AppToken**: the shared secret (`PCNODE_TOKEN`) compared against bearer
  values and the `pcnode` cookie.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **EPI-PCN-SC-001**: A phone on the network opens the panel and sees the
  current desktop within 2 s of the tab opening.
- **EPI-PCN-SC-002**: A volume, mute, brightness, or DPMS change takes visible
  effect on the PC within 1 s of releasing the control.
- **EPI-PCN-SC-003**: 100 % of unauthenticated requests to protected routes are
  refused (401 JSON or redirect), verified by smoke tests.
- **EPI-PCN-SC-004**: A "Listen 5 s" tap yields playable audio of the room
  within 10 s; no audio exists on the server before or after the request.
- **EPI-PCN-SC-005**: With pcnode stopped or unconfigured, the dashboard loses
  zero functionality outside the PC tab.

## Assumptions

- Single trusted operator (the person's own phone and PC); no multi-user model.
- The host is the NixOS/Hyprland machine `travis` with wpctl (PipeWire),
  brightnessctl, hyprctl, grim, arecord (alsa-utils), and ffmpeg available.
- Phone-side control ("read screen, reply message") is a separate phase-2
  Android companion, not part of this feature.
- em-pi's existing login gate is the outer auth boundary for proxied access.
- The sidecar is a plain user-level systemd service; no root, no daemon.
