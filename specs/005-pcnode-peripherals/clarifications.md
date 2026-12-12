---
artifact: clarifications
feature: 005-pcnode-peripherals
feat_code: PCN
status: resolved
created: 2026-12-12
updated: 2026-12-12
pipeline_version: 1.0.10
model: alibaba-token-plan/qwen3.8-flash
---
# Clarifications: pcnode — phone control of PC peripherals

Input scanned: conversation (2026-12-12), `docs/input/pcnode-peripherals.md`.

| # | Kind | Question | Resolution | Source |
|---|------|----------|------------|--------|
| A1 | Scope | Where does the PC-side code live — inside em-pi or separate? | Separate project at `~/Develop/pcnode`, integrated with em-pi via a proxy seam only. | Person: "build as plug-in or separate projects that's table to integrate with this project" |
| A2 | Tech | Language / framework? | Rust on topcoat (also dogfoods topcoat for this family of projects). | Person: "written in rust or use with topcoat, even use it for this project" |
| A3 | Scope | "control this mobile like read screen, reply message" — in this feature? | Deferred to a phase-2 Android companion (own idea file). This feature is PC-side peripherals reachable from the phone browser; the WebView cannot expose phone mic/camera/screen to a web page. | Person agreed to "start it" with the PC side first |
| A4 | Security | Who may reach pcnode? | Only the person's own devices. Binds loopback by default; the only path in is the em-pi dashboard (already login-gated) proxying with an injected bearer, or direct LAN use behind the unlock form. No multi-user, no roles. | Conversation; loopback default |
| A5 | Behavior | Continuous screen streaming or on-demand? | On-demand shot + optional 3 s auto-refresh checkbox. No continuous capture (privacy + CPU). | Design decision, stated in report language |
| A6 | Behavior | Mic: always-on listening? | No. A clip is recorded only while the Listen button's 5 s run, capped at 10 s. | Design decision |
| A7 | Integration | What if pcnode is not installed / down? | Dashboard shows the PC tab only when `EM_PCNODE_URL` is set; a dead sidecar surfaces a clear 502 line in the tab, dashboard keeps running. | em-pi convention (optional-external-binary degradation) |
| C1 | Config | Token handling on the phone? | The phone never holds the pcnode token; the dashboard injects the bearer from `EM_PCNODE_TOKEN` server-side. Direct use needs the unlock form once (30-day cookie). | Design decision |
| D1 | Deploy | How does pcnode run on the PC? | systemd user service (`pcnode.service`), same pattern as the other em-pi user services. | Host convention |

No unresolved items → PASS, continue to spec.
