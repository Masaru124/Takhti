# AGENTS.md — Engineering Contract & Operating Rules for Takhti

> **Status:** Pre-code planning phase (Documentation complete; no `packages/` or `apps/` source exists yet).
> **Working Name:** **Takhti** (provisional until live domain/npm/GitHub availability checks pass — see [docs/NAMING.md](docs/NAMING.md)).
> **License Target:** MIT

This file defines non-negotiable engineering, honesty, security, and documentation rules for all AI coding agents and human contributors working in this repository.

---

## 1. Core Engineering Philosophy

1. **Report what happened, not what you intended (GRAVITAS Invariant #1–6).**
   - Read target files, callers, and tests before modifying anything.
   - Stay inside the declared task scope; do not silently rewrite unrelated modules or docs.
   - No task is complete until an executable validator (test, typecheck, build, CSP check, or diff check) passes *after* the final mutation.
   - Never exact-retry a failed command without changing diagnosis, inputs, or strategy.
   - Flag unverifiable claims explicitly (e.g., live GST portal schemas, statutory amendments after the rule snapshot date, uninspected Tally exports).
2. **Anti-Sycophancy by Default.**
   - Challenge weak premises, stale statutory claims, and premature scope expansion *before* implementing.
   - Never agree with a design decision purely because the user or a prior doc suggested it; record substantive trade-offs and edge cases in [CONTEXT.md](CONTEXT.md).
3. **Deterministic Tax Logic Only — Zero AI Hallucination in Rules.**
   - Every GST, HSN, IMS, ITC, or MSMED rule MUST be a pure, deterministic, unit-tested TypeScript function with an explicit **Rule ID** (`TKT-*`) and **statutory citation + verified date** matching [docs/SPEC.md](docs/SPEC.md).
   - Never call an LLM API or embed probabilistic tax classification in rule outputs.
   - Never claim *"legal compliance guarantee"* or *"live active GSTIN verification"* from offline checks.

---

## 2. Hard Architecture & Privacy Guardrails

| Guardrail | Rule |
| :--- | :--- |
| **Zero-Upload Execution** | 100% of file parsing, validation, reconciliation, PDF generation, and exports execute in the browser (`packages/core` + Web Workers). Zero backend APIs, zero file uploads, zero accounts. |
| **Strict CSP** | Production `apps/web` MUST ship `Content-Security-Policy` blocking outbound `connect-src` (only `'self'` allowed). No third-party CDNs, fonts, analytics, pixels, or telemetry. |
| **Dependency Safety** | Never install frozen/vulnerable `xlsx@0.18.5` from npm. Follow [docs/TECH_STACK.md](docs/TECH_STACK.md) for spreadsheet parsing and Worker isolation. |
| **No Heavyweight Bloat** | Do not turn Takhti into a full ERP, ledger DB, WhatsApp Business API bot, OCR pipeline, or Account Aggregator client. Those are explicit non-goals in [docs/PRD.md](docs/PRD.md). |
| **No Formula Injection** | Every CSV/XLSX export MUST neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters in untrusted text cells (see [docs/SECURITY_PRIVACY.md](docs/SECURITY_PRIVACY.md)). |
| **Offline-First** | Every tool in `apps/web` must remain runnable with Wi-Fi disabled after first load (Service Worker / PWA precache). |

---

## 3. Repository Structure (Planned — Do Not Create Until Phase 1 Starts)

```text
takhti/
├── AGENTS.md                 # This file
├── CONTEXT.md                # Living project state, decisions, open questions
├── docs/                     # Planning, research, specs, ADRs, guides
├── packages/
│   └── core/                 # Pure TS, zero-DOM, MIT rule & reconciliation engine
│       ├── src/
│       │   ├── constants/    # State codes, rule metadata, verified dates
│       │   ├── validators/   # GSTIN Mod-36, Rule 46, HSN length, PoS vs tax head
│       │   ├── parsers/      # Column mapper, normalized row builder, JSON parsers
│       │   ├── reconcile/    # Invoice number normalizer, matcher, diff buckets
│       │   ├── aging/        # 180-day ITC, Sec 43B(h), MSMED Sec 16 interest
│       │   └── export/       # Safe CSV/XLSX/JSON builders (formula-safe)
│       └── tests/            # Unit + property + anonymized real-world fixtures
└── apps/
    └── web/                  # Static Vite + React + TS PWA (Cloudflare Pages)
        ├── public/           # _headers (CSP), icons, offline manifest
        └── src/
            ├── shell/        # Hub, search, Cmd+K palette, offline/CSP badge
            ├── workers/      # Heavy XLSX/CSV/PDF/reconcile Web Workers
            └── tools/        # One isolated folder per tool
```

---

## 4. Verification Hierarchy (Before Claiming Done)

For any code change, verify in this order and paste observed command output:
1. `pnpm --filter @takhti/core test` (deterministic rule & fixture tests)
2. `pnpm typecheck` (`tsc --noEmit` across all workspaces)
3. `pnpm lint` (ESLint / Biome / formatting)
4. `pnpm --filter @takhti/web build` (static bundle succeeds cleanly)
5. Runtime checks for UI/security changes: offline Service Worker test, CSP header verification (`connect-src 'self'`), bundle budget check, zero outbound network requests in DevTools.
6. End verification reports with exact line: `VERDICT: PASS` or `VERDICT: FAIL -- [reason]`.

---

## 5. Statutory Rule Maintenance Protocol

When updating any tax rule, threshold, state code, RBI Bank Rate, or JSON schema:
1. Cite the exact CBIC Notification / Circular / Act section / RBI press release and effective date.
2. Update `docs/SPEC.md` and `docs/RESEARCH.md` **in the same change** as `packages/core/src/constants/`.
3. Bump `RULE_SNAPSHOT_DATE` so every tool header badge updates visibly.
4. Add or update regression tests covering **both** pre-change and post-change financial years (e.g., FY 2023–24 under Sec 73/74 vs. FY 2024–25+ under Sec 74A).

---

## 6. Documentation Sync Protocol

Whenever a task changes scope, stack, data models, rules, or phase status:
- Update [CONTEXT.md](CONTEXT.md) at the end of the session (keep it concise, factual, dated).
- Never let `docs/SPEC.md`, `docs/ARCHITECTURE.md`, and `packages/core/src/types.ts` drift out of sync.
- Keep `msme` (the original input research memo) read-only as historical source material; corrections live in [docs/RESEARCH.md](docs/RESEARCH.md).
