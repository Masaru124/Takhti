# Takhti Documentation Index

Welcome to the pre-code planning dossier for **Takhti** (provisional name), a zero-upload, browser-local, open-source suite of deterministic Indian GST, invoice, and MSME paperwork utilities.

> **Start here before writing any code.** The repo is intentionally in Phase 0 (planning & docs complete, no app code yet).

## Recommended Reading Order

| # | Document | What It Answers |
| :-: | :--- | :--- |
| 1 | [../CONTEXT.md](../CONTEXT.md) | Current status, locked decisions, open questions, unverified items |
| 2 | [../AGENTS.md](../AGENTS.md) | Non-negotiable rules for contributors and AI coding agents |
| 3 | [NAMING.md](NAMING.md) | Full `glacierphonk/naming` 7-step dossier & collision checks |
| 4 | [RESEARCH.md](RESEARCH.md) | JellyKit origin, OSS GST landscape, verified GST law, audit of `../msme` |
| 5 | [PRD.md](PRD.md) | Vision, target users, non-goals, OSS success metrics, risk register |
| 6 | [FEATURES.md](FEATURES.md) | Complete 11-tool catalog, priorities (P0/P1/P2/Out), I/O matrix |
| 7 | [TECH_STACK.md](TECH_STACK.md) | Stack choices, ADRs, spreadsheet CVE analysis, Cloudflare Pages decision |
| 8 | [ARCHITECTURE.md](ARCHITECTURE.md) | Monorepo layout, Worker data flow, canonical TypeScript data model |
| 9 | [SPEC.md](SPEC.md) | Exact deterministic rule IDs (`TKT-*`), Mod-36, matching & aging math |
| 10 | [UIUX.md](UIUX.md) | "Touchstone Ledger" design system, hub & tool UX flows, accessibility |
| 11 | [SECURITY_PRIVACY.md](SECURITY_PRIVACY.md) | Threat model, CSP, CSV formula-injection & zip-bomb defenses |
| 12 | [TESTING.md](TESTING.md) | Test strategy, real-world messy fixture plan, offline/CSP validators |
| 13 | [PHASES.md](PHASES.md) | Phased build roadmap with strict entry/exit gates & checkpoints |
| 14 | [NON_GOALS.md](NON_GOALS.md) | Permanent non-goals & scope boundary (plus 2 optional separate-repo ideas) |

## Document Rules

- **Single source of truth:** Rule IDs (`TKT-*`) and statutory dates live in [SPEC.md](SPEC.md). Other docs reference them rather than duplicating divergent numbers.
- **Original memo preserved:** [../msme](../msme) is kept untouched as the starting input artifact; its factual corrections are logged in [RESEARCH.md](RESEARCH.md).
- **Confidence labeling:** Anything not directly verified against live tools/files (e.g. `whois`, real Tally exports, CBIC HSN CSV redistribution terms) is marked explicitly as **Unverified / Action Required** in [CONTEXT.md](../CONTEXT.md).
