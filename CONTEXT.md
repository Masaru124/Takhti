# CONTEXT.md — Living Project Context for Takhti

> **Last Updated:** 2026-12-31
> **Current Phase:** Complete Zero-API Suite — **12 Live Tools Verified** (`VERDICT: PASS`; API-heavy items permanently excluded in [docs/NON_GOALS.md](docs/NON_GOALS.md))
> **Rule Snapshot Date (Docs):** 2026-12-31 (FY 2026–27)

Keep this file under ~150 lines. Update it whenever a material decision changes, a phase gate passes, or an assumption is invalidated.

---

## 1. Project Snapshot

- **Working Name:** **Takhti** (*traditional writing slate — user-selected 2026-12-31; provisional pending manual registrar/npm/GitHub checks; `Kasot` kept as backup*). See [docs/NAMING.md](docs/NAMING.md).
- **One-line Pitch:** Zero-upload, browser-local, open-source suite of deterministic Indian GST, invoice, and MSME paperwork utilities — inspired by JellyKit's architecture, purpose-built for accuracy and trust.
- **Goal:** Open-source (MIT), genuinely useful public utility — **NOT** a monetized SaaS startup, **NOT** an ERP, **NOT** an AI tax advisor.
- **Target Deployment:** Static SPA/PWA on **Cloudflare Pages** (zero backend, zero database, strict CSP `connect-src 'self'`).
- **Source of Inspiration:** [msme](msme) (original thesis memo, kept read-only with caveats documented in [docs/RESEARCH.md](docs/RESEARCH.md)) + JellyKit browser-local model (`jellykit.site` original by Abhinav Jha; `jellykit.net` independent engineering workbench).

---

## 2. Locked Decisions (with Rationale)

| ID | Decision | Why |
| :--- | :--- | :--- |
| D-01 | **Open-source utility, not SaaS** | User explicitly stated goal is a good, very useful open-source project. Drops billing/CAC/pricing tactics while keeping utility/adoption rigor. |
| D-02 | **100% browser-local, zero-upload, strict CSP** | Beats Docker/ERPNext onboarding friction and solves financial-file privacy anxiety. Verifiable offline. |
| D-03 | **11 tightly scoped tools (not 540)** | MSMEs/CAs have ~10 recurring jobs. Shallow vibe-coded tax tools create liability and rot. Depth & accuracy > breadth. |
| D-04 | **Deterministic rules only (no LLM tax logic)** | Tax/reconciliation errors are unacceptable. Every flag carries a `TKT-*` Rule ID and cited statute/effective date. |
| D-05 | **Separate `@takhti/core` (pure TS) from `apps/web`** | Enables thorough Vitest testing, PR contributions, and optional Phase 5 CLI/local MCP without polluting browser UI. |
| D-06 | **Do NOT use `xlsx@0.18.5` from npm** | Frozen since 2022 with known prototype-pollution/ReDoS CVEs. Plan pinned SheetJS `0.20.3` CDN tarball with lockfile/SRI verification OR isolated `read-excel-file` + `write-excel-file` (decide at Phase 1 setup spike). |
| D-07 | **Host on Cloudflare Pages, not Vercel Hobby** | Learns from `jellykit.site`'s Vercel bandwidth pause incident during viral spikes. |
| D-08 | **Working name = `Takhti`** | User selected `Takhti` on 2026-12-31 (clean slate / local RAM metaphor; zero GST/accounting collisions; minor unrelated GitHub hits + `takhti`/`takti` spelling caveat noted). `Kasot` retained as backup. Still requires manual `whois`/`npm`/`gh` check. |
| D-09 | **Phase 1 build started (2026-12-31)** | User explicitly directed starting Phase 1 implementation using Next.js. |
| D-10 | **Use Next.js (`output: 'export'`) + post-build SHA-256 CSP & SW generator** | User overruled Vite recommendation (2026-12-31). Preserves strict `script-src 'self' 'sha256-...'` (no `'unsafe-inline'`), `connect-src 'self'`, and full offline PWA via `apps/web/scripts/build-csp-and-sw.mjs`. See updated ADR-007 in [docs/TECH_STACK.md](docs/TECH_STACK.md). |
| D-11 | **Use `npm` workspaces (not `pnpm`)** | Environment has Node `v26.13.0` + npm `12.2.3`; `pnpm` is not installed. Zero extra tooling needed. |

---

## 3. Corrections Applied to Original `msme` Memo

Key flaws caught via `anti-sycophancy` & web verification (full log in [docs/RESEARCH.md](docs/RESEARCH.md)):
1. **Section 74 penalty claim overstated** → Replaced with **Section 74A** (FY 2024–25+: 10%/₹10k non-fraud, zero penalty if paid before SCN/60 days; 100% only for fraud/suppression) + **Section 77/19** interest-free relief for wrong tax head.
2. **Section 43B(h) omitted** → Added 15/45-day MSME buyer tax-deduction disallowance rule.
3. **TallyPrime rental pricing omitted** → Added Silver rental (₹750/mo or ₹8,100/yr + GST).
4. **Source skepticism noted** → Razorpay Fix My Itch 67.5 = NLP score (not WTP); Tally 15–22 hrs = vendor marketing; India SME Forum ₹1.5L/yr = lobbying estimate.
5. **No WhatsApp Business API / OCR / Account Aggregator** → Removed high-cost, ban-risk, regulatory features; kept `wa.me` links and browser-local files.

---

## 4. Explicit Open Questions & Unverified Items

Items we **cannot** verify from this planning session (must be resolved in Phase 0/1):
- [ ] **Manual name availability check:** Run `whois`, `npm view takhti`, `npm view @takhti/core`, and `gh repo view` for `Takhti` (backup: `Kasot`).
- [ ] **Real-world anonymized fixtures:** Obtain 1–3 real anonymized Excel/CSV/JSON exports (Tally Purchase Register, Zoho export, GST Portal GSTR-2B JSON, IMS Excel offline export) from a CA, trader, or freelancer — **never rely solely on synthetic CSVs**.
- [ ] **Spreadsheet library spike (Phase 1 entry):** Verify SHA-512 & Vite Worker bundling for `xlsx-0.20.3.tgz` vs. `read-excel-file` + `write-excel-file` (plus `.xls` legacy support requirement from real Tally exports).
- [ ] **CBIC HSN/SAC master JSON source & license:** Confirm exact downloadable government CSV/Excel snapshot and redistribution rights before bundling Tool #3 (`HSN/SAC Lookup`).
- [ ] **Exact IMS Excel offline template headers:** Verify latest GST portal IMS offline utility column names against a real downloaded `.xlsx` file before finalizing Tool #5's default preset.
- [ ] **Milestone 1 ordering confirmation:** Confirm whether to start coding Milestone 1 with Tools #1, #2, #4 first (recommended) or include Tool #5 immediately.

---

## 5. Document Map

| File | Purpose |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Engineering invariants, privacy/CSP guardrails, verification hierarchy |
| [docs/README.md](docs/README.md) | Docs index & reading order |
| [docs/NAMING.md](docs/NAMING.md) | `glacierphonk/naming` 7-step dossier & finalist rubric |
| [docs/RESEARCH.md](docs/RESEARCH.md) | JellyKit origin, OSS landscape, GST statutory verification, `msme` audit |
| [docs/PRD.md](docs/PRD.md) | Product vision, personas, goals, non-goals, OSS success criteria |
| [docs/FEATURES.md](docs/FEATURES.md) | 11-tool catalog, priority matrix (P0/P1/P2/Out), inputs/outputs |
| [docs/TECH_STACK.md](docs/TECH_STACK.md) | Stack choices, security CVEs, ADRs, hosting trade-offs |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Monorepo layout, Worker pipeline, canonical TS data model, storage |
| [docs/SPEC.md](docs/SPEC.md) | Deterministic rule specs (`TKT-*`), algorithms, formulas, edge cases |
| [docs/UIUX.md](docs/UIUX.md) | Touchstone Ledger design system, UX flows, accessibility, microcopy |
| [docs/SECURITY_PRIVACY.md](docs/SECURITY_PRIVACY.md) | Threat model, CSP, CSV formula injection, zip-bomb limits |
| [docs/TESTING.md](docs/TESTING.md) | Test pyramid, messy-fixture strategy, offline/CSP checks |
| [docs/PHASES.md](docs/PHASES.md) | Phased roadmap, entry/exit gates, validation checkpoints |

---

## 6. Session History

- **2026-12-31:** Audited `msme` with `anti-sycophancy`, `prove-the-premise`, `hobby-or-business`, `one-real-conversation`. User clarified goal = genuinely useful open-source project inspired by `jellykit.net`. Researched JellyKit origin (`jellykit.site` vs `jellykit.net`), OSS GST landscape, statutory rules (Sec 74A/77/43B(h)/Rule 46/IMS/Mod-36/GSTR-2B/RBI Bank Rate 6.25%), spreadsheet library CVEs, and ran `glacierphonk/naming` workflow. Produced full pre-code documentation suite.
- **2026-12-31 (rev 2):** User selected **Takhti** (renamed across all 14 docs + rule IDs `KST-*` → `TKT-*`; `Kasot` kept as backup). Pressure-tested **Next.js vs. Vite** via `anti-sycophancy`; user overruled and directed **Next.js only** (`output: 'export'`), recorded in updated **ADR-007**.
- **2026-12-31 (rev 7–8):** Implemented zero-API gap closures (`T12` Bank Statement ↔ Paid Invoice Audit, `T02` TCS/BOS/RCM rules, `T05` portable Pending IMS Snapshot JSON — 27/27 Vitest, 15/15 Next.js routes, 101 precached SW assets, max CSP `638 B`, `verify_all.py` + `verify_real_world.py` PASS, 0 errors/CSP/external). Permanently removed API-heavy/unreliable features (WhatsApp Business API, OCR, Account Aggregator, live IRN, live Udyam, bundled static GST rates) from core roadmap into [docs/NON_GOALS.md](docs/NON_GOALS.md), keeping only 2 optional separate-repo companion ideas (live GSTN status check, GSP 2B/IMS sync).
