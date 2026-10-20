---
doc_type: flow-draft
title: {{title}}
subtitle: {{subtitle}}
version: "{{version}}"
date: {{date}}
author: {{author}}
status: Draft for internal review, not yet confirmed with the client
cover: false
---

<!--
  Authoring guide (comments are stripped from the output).
  - Sequence diagrams only, no narrative or review boxes. Flow numbers must match the full flow document.
  - Use this to sketch flows before they are confirmed; promote to the full flow document afterwards.
-->

# {{title}} — {{subtitle}}

Sequence diagrams only. Flow numbers match `flow-sequence-diagrams.md`; `❓ Q-xxx` marks an open point, `📄` a step taken from a supplied document, `🧩` our proposal.

## 1. «First flow»

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant App
    participant API
    U->>App: «Action»
    App->>API: «Request»
    API-->>App: «Response»
```
