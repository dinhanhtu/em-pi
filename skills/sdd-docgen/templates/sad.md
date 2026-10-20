---
doc_type: sad
title: {{title}}
subtitle: {{subtitle}}
version: "{{version}}"
date: {{date}}
author: {{author}}
status: Draft
questions: clarification-questions.md
---

<!--
  Authoring guide (comments are stripped from the output).
  - Replace every «...» placeholder; `docgen.py check` fails while any remain.
  - Mark Vinova's own design choices "(proposed)" and open points "Q-xxx" (defined in the questions file above).
  - Diagrams are ```mermaid blocks. Put a "Figure N. Title" line directly under a block, or caption="..." on the fence.
  - Tables are pipe tables; a "Table: title" line directly above overrides the caption taken from the heading.
  - Do not type a cover page, page numbers or a contents list: the build generates them.
-->

## Version History

| Version | Date | Author | Notes |
|---|---|---|---|
| {{version}} | {{date}} | {{author}} | Initial creation. Built on «list the source documents» |

Items marked **(proposed)** are «company»'s design choice where no client document decides the point. Items marked **Q-xxx** are open questions in `clarification-questions.md`; Section 3.3 lists the ones that change the design.

<!-- docgen:toc -->

<!-- docgen:figures -->

<!-- docgen:tables -->

# 1. Executive Summary

«Two or three paragraphs: what the platform replaces, who uses it (customers, client staff, stall/branch staff), the runtime shape in one sentence.»

The three commitments below govern every design decision in this document.

1. **«Commitment 1.»** «Why it is non-negotiable.»
2. **«Commitment 2.»** «Why it is non-negotiable.»
3. **«Commitment 3.»** «Why it is non-negotiable.»

# 2. Business and System Context

## 2.1 The Client's Business

«How the business works today. Source: requirements document and quotation scope.»

## 2.2 The Previous System

«What exists today and why it is replaced. Delete the section if there is none.»

## 2.3 Stakeholders

| Stakeholder | Role | Interest in the platform |
|---|---|---|
| «Customer» | «Role» | «What they need» |

## 2.4 External Systems

| System | Type | Purpose and ownership |
|---|---|---|
| «Payment gateway» | «REST API» | «What it does, who owns it» |

```mermaid
flowchart LR
    users([Users]) --> platform[Platform]
    platform --> ext[External systems]
```

Figure 1. «System context»

# 3. Architecture Requirements and Constraints

## 3.1 Confirmed Business Requirements

| Requirement | Source | Architectural impact |
|---|---|---|
| «Requirement» | «Document, section» | «Impact» |

## 3.2 Technical Constraints

«Fixed technologies, hosting region, integration modes. Cite the document that fixes each one.»

## 3.3 Open Decisions That Change the Design

| Question | Decision needed | Design impact if it goes the other way |
|---|---|---|
| Q-«A01» | «Decision» | «Impact» |

# 4. Solution Architecture

## 4.1 Architectural Style

«Style, deployable units, why this style and not the alternatives. Mark choices (proposed).»

## 4.2 Architecture Principles

1. **«Principle.»** «Consequence in practice.»

## 4.3 System Context and Container View

```mermaid
flowchart TB
    user([User]) --> app[Application]
    app --> db[(Database)]
```

Figure 2. «Container view»

## 4.4 Logical Layering

«Layers and the dependency rule between them.»

## 4.5 Cross-Cutting Concerns

| Concern | Approach |
|---|---|
| «Logging, config, i18n, errors» | «Approach» |

# 5. Functional Decomposition

## 5.1 Module Catalogue

| Module | Responsibility | Owns data | Depends on |
|---|---|---|---|
| «Module» | «Responsibility» | «Tables» | «Modules» |

## 5.2 Module Boundaries and Why They Sit Where They Do

«Reasoning for the cuts, especially the contested ones.»

# 6. Key Architecture Flows

## 6.1 «First key flow»

«Narrate the flow as a chain of steps. Cite the source of each external step.»

```mermaid
sequenceDiagram
    autonumber
    participant A as Client
    participant B as Server
    A->>B: Request
    B-->>A: Response
```

Figure 3. «Flow name» - Sequence

# 7. Data Architecture

## 7.1 Data Lifecycle

«Where data is created, changed, archived, deleted.»

## 7.2 Data Stores

| Store | Technology | Holds | Retention |
|---|---|---|---|
| «Primary database» | «Engine» | «Records» | «Period» |

# 8. Integration Architecture

## 8.1 Integration Catalogue

| Integration | Direction | Protocol | Auth | Failure handling |
|---|---|---|---|---|
| «System» | «In/Out» | «REST/webhook» | «Method» | «Retry, alert» |

## 8.2 Integration Patterns

«Idempotency, retries, queues, signatures.»

# 9. Security Architecture

## 9.1 Principles

«Security principles and the data the platform refuses to hold.»

## 9.2 Authentication

«Customer and staff authentication, token lifetime.»

## 9.3 Authorisation

| Role | Can | Cannot |
|---|---|---|
| «Role» | «Actions» | «Actions» |

## 9.4 Data Protection

«Encryption in transit and at rest, personal data handling, key ownership.»

# 10. Infrastructure and Deployment

## 10.1 Hosting

«Cloud, region, account ownership, network layout.»

## 10.2 Environments

| Environment | Purpose | Data |
|---|---|---|
| «Production» | «Purpose» | «Real or masked» |

## 10.3 Delivery Pipeline

«Build, scan, deploy, rollback.»

## 10.4 Backup and Disaster Recovery

«RPO, RTO, backup schedule, restore test.»

# 11. Non-Functional Requirements

| Quality | Target | How the design meets it |
|---|---|---|
| «Concurrent users» | «Number» | «Mechanism» |

# 12. Risks

## 12.1 Key Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| «Risk» | «L/M/H» | «L/M/H» | «Mitigation» |

# 13. Appendix

## Appendix A. Glossary

| Term | Meaning |
|---|---|
| «Term» | «Meaning» |
