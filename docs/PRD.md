# PRD.md — Product Requirements Document (Takhti)

> **Working Name:** **Takhti** (provisional — see [NAMING.md](NAMING.md))
> **License:** MIT Open Source
> **Status:** Draft v1.0 (Pre-Code Planning)
> **Last Updated:** 2026-12-31

---

## 1. Problem Statement

Indian B2B micro/small businesses, freelancers, bookkeepers, and Chartered Accountants (CAs) already have tools they trust (WhatsApp, Excel, TallyPrime, Zoho Books, the GST portal). Yet every monthly GST cycle creates **mechanical, repetitive file failures** across the seams *between* those tools:

1. **Silent invoice errors before dispatch/filing:** Single-digit GSTIN typos, wrong tax head (`CGST+SGST` vs. `IGST`) relative to Place of Supply, duplicate/gapped invoice serials, missing Rule 46 fields, short HSN digits, and rounding drift.
2. **Painful monthly reconciliation:** Comparing messy Tally/Zoho/Excel purchase registers against GST Portal **GSTR-2B JSON** and **IMS Excel/JSON** exports where invoice numbers rarely match verbatim (`INV/26-27/0042` vs `0042` vs `INV-42`).
3. **Blind aging deadlines:** Missing the **180-day ITC reversal** clock or **15/45-day Section 43B(h)** overdue MSME payment cutoff ahead of March 31.
4. **Awkward small paperwork chores:** Turning an Excel sales sheet into clean GST invoice PDFs, inspecting unreadable GSTR-1/3B JSON, cleaning ugly vendor CSVs, or computing MSMED Sec 16 delayed-payment interest.

Existing open-source tools are either **tiny developer libraries** (regex/checksum only) or **heavyweight self-hosted ERPs** (ERPNext + India Compliance). Commercial tools require accounts, uploads, subscriptions, or switching workflows.

---

## 2. Vision & Product Thesis

> **Takhti is the browser-local, zero-upload, open-source touchstone for Indian GST & MSME files.**

Users open a static web page, drop their existing Excel/CSV/JSON/PDF files, get deterministic checks and clean exports in seconds, and **0 bytes ever leave their computer**. No login, no Docker, no server, no ads, no AI guesswork.

Inspired by **JellyKit's** zero-friction local-first architecture, adapted to Indian GST's reality: **11 deeply tested, cited, domain-specific utilities instead of 540 shallow ones.**

---

## 3. Target Users (Split Honestly — Not "All MSMEs")

| Persona | Primary Pain | Tools They Actually Touch | Success Signal |
| :--- | :--- | :--- | :--- |
| **P1: CA / GST Practitioner / Article Clerk** *(Highest repeat frequency)* | Reconciling 20–100 clients' messy Excel/Tally exports against GSTR-2B/IMS every month; checking serials & GSTINs pre-filing. | Tools #1, #2, #5, #6, #7, #10 | Cuts monthly diff prep & catches mismatches without uploading client data. |
| **P2: Small B2B Trader / Agency / Distributor** *(50–500 invoices/mo)* | Batch sales register checks, Excel→PDF dispatch, chasing overdue payments, avoiding 43B(h) / 180-day surprises. | Tools #1, #2, #4, #6, #8, #9, #11 | Drops Excel in → exports validated PDFs/action sheet in < 2 minutes. |
| **P3: Freelancer / Solo Consultant** | Occasional GST calc, Rule 46 sanity check, PDF redaction/watermark, MSMED Sec 16 interest draft. | Tools #1, #3, #4, #9, #11 | Opens once a month, gets the exact answer, closes tab. |
| **P4: Indian Dev / Tool Builder** | Needs audited, deterministic GSTIN/PoS/reconcile/aging TypeScript primitives without GPL ERP lock-in. | `@takhti/core` (MIT) & future CLI/MCP | Installs package or forks cleanly to embed in their own apps. |

*Explicitly NOT targeting:* B2C cash-only kiranas/salons under GST threshold who do not issue B2B GST invoices or reconcile GSTR-2B/IMS.

---

## 4. Product Goals & Non-Goals

### Goals (v1–v3)
1. **Zero-upload privacy you can verify:** Strict CSP (`connect-src 'self'`), zero third-party requests, full offline PWA operation after first load.
2. **Deterministic, cited accuracy:** Every warning/error carries a `TKT-*` Rule ID, plain-English fix, and statutory citation + rule snapshot date (e.g., `FY 2026–27`).
3. **File-in / Clean-file-out (zero lock-in):** Works directly with the Excel/CSV/JSON files users *already export* from Tally, Zoho, Vyapar, myBillBook, Excel, or the GST portal.
4. **Contributor-friendly open source:** Clean separation between `@takhti/core` (pure TS + fixtures) and `apps/web` (static UI), MIT licensed, easy for Indian devs/CAs to submit rule PRs.
5. **Near-zero operating cost:** Static Cloudflare Pages hosting survives traffic spikes with zero server compute bill.

### Explicit Non-Goals (Say No Until Proven Otherwise)
- **NOT** an accounting system, double-entry ledger, ERP, or replacement for Tally/Zoho/ERPNext.
- **NOT** a cloud SaaS (no accounts, no login, no database, no file storage, no sync).
- **NOT** a WhatsApp Business API bot or automated bulk messaging platform (only generates 1-click `wa.me` share links).
- **NOT** an OCR / handwritten photo scanner (high error/hallucination rate violates trust).
- **NOT** connected to Account Aggregators / bank APIs / GSPs (requires KYC, backend secrets, and legal compliance).
- **NOT** a live active/cancelled GSTIN verifier (offline JS cannot query GSTN; provide direct links to the official GST portal check).
- **NOT** an AI/LLM tax advisor or legal compliance guarantee.

---

## 5. Open-Source Success Metrics (No SaaS Vanity Metrics)

Because Takhti is an open-source public utility (not a revenue startup), we measure **real utility and correctness**, not MRR or hype:

| Dimension | Metric / Signal | Target |
| :--- | :--- | :--- |
| **Correctness** | Rule & anonymized real-world fixture test pass rate | **100%** passing in CI before every release |
| **Privacy** | Outbound network requests after app load during file processing | **0 bytes / 0 requests** (verified in automated E2E) |
| **Offline reliability** | Full tool suite runnable with network disabled | **100%** of shipped tools |
| **Real-world validation** | Anonymized exports tested from real CAs/traders/freelancers | **≥ 3** real export formats before Phase 2 freeze |
| **Performance** | Local processing of 10,000-row purchase register + GSTR-2B JSON | **< 2.5 s** inside Web Worker without blocking UI |
| **Community health** | External issues/PRs fixing real export quirks or rule updates | Organic repeat usage + clear maintainer triage |

---

## 6. Key Risks & Mitigations (Anti-Sycophancy Risk Register)

| Risk | Severity | Why It Matters | Mitigation |
| :--- | :---: | :--- | :--- |
| **R1: Synthetic-CSV blindness** | High | Real Tally/Zoho/GST-portal exports have merged header rows, trailing spaces, mixed date formats, credit notes, and multi-rate line items. | Collect ≥ 3 real anonymized exports in Phase 0/2; build interactive column mapper + saved `localStorage` presets. |
| **R2: Stale tax rules / maintenance rot** | High | GST circulars, HSN codes, IMS rules, and RBI Bank Rate change regularly. | Visible `RULE_SNAPSHOT_DATE` badge in every tool; editable RBI Bank Rate input; explicit disclaimer; simple single-file rule constants for PRs. |
| **R3: Spreadsheet parser CVEs / browser freezes** | High | `xlsx@0.18.5` has unpatched prototype pollution/ReDoS; huge files freeze main thread. | Ban `xlsx@0.18.5`; run parser inside Web Worker with file-size (25 MB) & row (100k) caps; neutralize CSV formula injection on export. |
| **R4: Users mistake offline check for legal sign-off** | Medium | A clean Mod-36 checksum doesn't prove a supplier GSTIN is Active or ITC is legally eligible. | Clear, non-alarmist inline banner on every report: *"Mechanical check only — verify active GSTIN status on gst.gov.in and confirm edge cases with your CA."* |
| **R5: Scope creep into ERP / AI** | Medium | Solo maintainers burn out when utilities grow databases and bots. | Enforce Non-Goals in `AGENTS.md`; keep `@takhti/core` pure TS and `apps/web` static. |
| **R6: Copycat / lookalike domains** | Low–Med | Seen directly with JellyKit (`.site` vs `.net` vs `.dev` vs meme coins). | Single canonical GitHub repo (MIT), clear canonical URL in README/app footer, signed/reproducible builds, strict CSP. |

---

## 7. Licensing, Attribution & Disclaimer Policy

- **Code license:** MIT (permissive so Indian devs, startups, and CAs can freely inspect, reuse, and embed `@takhti/core`).
- **Reference data (HSN/SAC):** Must verify exact government source redistribution terms and keep source URL + date in `packages/core/src/constants/NOTICE.md`.
- **Standard footer disclaimer (concise, non-legalese):**
  *"Takhti runs 100% locally in your browser — your files never leave this device. Checks are deterministic, mechanical pre-flight aids based on rule snapshot [DATE], not legal, tax, or CA advice. Always verify live GSTIN status and filing decisions with your Chartered Accountant or gst.gov.in."*
