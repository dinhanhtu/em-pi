---
doc_type: flow
title: {{title}} - {{subtitle}}
version: "{{version}}"
date: {{date}}
author: {{author}}
---

<!--
  Authoring guide (comments are stripped from the output).
  - One level-2 section per flow, numbered. Each flow = one mermaid sequenceDiagram + a review line.
  - The review line is one paragraph of "☐ item" entries on a single line; the html turns it into tick boxes saved in the browser.
  - Mark every step: 📄 taken from a supplied document (cite the section), 🧩 our proposal, ❓ Q-xxx open point.
  - Put the whole-system C4 views first in section 0, then the flows in business order.
-->

# {{title}} - {{subtitle}}

| | |
|---|---|
| Prepared | {{date}} |
| Purpose | «Walk through each end-to-end flow with the client, confirm the happy path, settle the open points» |
| Companion file | `clarification-questions.md` (question IDs such as **Q-B14** refer to it) |
| Sources | «Document names and the short codes used below» |

## Legend

- `❓ Q-xxx` — open point; we drew our proposal but need your decision.
- `📄` — step is taken straight from a supplied document (reference given).
- `🧩` — step is our proposal; **no document defines it**.
- Boxes marked `☐` at the end of each flow are the items to tick or correct in the review session.
- Participants: «App, API, CMS, external systems, one line each».

## 0. System overview (C4 model)

**C1 — System context: who and what talks to the platform**

```mermaid
flowchart TB
    user([User]) --> platform[Platform]
    platform --> ext[External system]
```

## 1. «First flow»

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant App
    participant API
    U->>App: «Action»
    App->>API: «Request» 📄 «Doc §x»
    API-->>App: «Response»
    Note over App,API: ❓ Q-«A01» «open point» (proposal)
```

☐ «Happy path is correct»  ☐ «Failure behaviour acceptable»
