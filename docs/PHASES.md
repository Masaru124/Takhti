# PHASES.md — Phased Implementation Roadmap & Gates

> **Current Status:** **Phase 0 Complete (Docs Ready)** — awaiting user approval to start Phase 1 coding + manual naming/fixture actions.
> **Execution Rule:** Do not advance past a phase gate until every exit validator passes with observed output.

---

## Phase Overview

```mermaid
flowchart LR
    P0["Phase 0: Research & Docs (DONE)"] --> P1["Phase 1: Core + Shell + T01, T02, T04"]
    P1 --> P2["Phase 2: Reconcile & Aging Wedge (T05, T06)"]
    P2 --> P3["Phase 3: Paperwork Pack (T03, T07–T11)"]
    P3 --> P4["Phase 4: OSS Launch & Governance"]
    P4 -. "Optional" .-> P5["Phase 5: CLI & Local MCP"]
```

---

## Phase 0 — Research, Naming & Foundation Docs *(Current — Docs Done)*

- **Deliverables:**
  - [x] Deep research on JellyKit (`jellykit.site` vs `jellykit.net`), OSS GST landscape, GST law (Sec 74A/77/43B(h)/Rule 46/IMS/Mod-36/RBI Bank Rate), spreadsheet CVEs
  - [x] `glacierphonk/naming` 7-step dossier → **Takhti** (provisional)
  - [x] Complete pre-code docs (`AGENTS.md`, `CONTEXT.md`, `docs/*`)
- **Manual Human Exit Items (recommended before or parallel to Phase 1):**
  - [ ] Confirm final project name (**Takhti** vs runner-ups) & run `whois` / `npm view` / `gh repo view`.
  - [ ] Ask **1 Indian CA, trader, or B2B freelancer** for 15 minutes + 1–3 **anonymized** real exports (Tally/Zoho Purchase Register, GSTR-2B JSON, IMS Excel offline export).

---

## Phase 1 — Monorepo, Core Engine, Shell & Pre-Flight Tools (`P0`)

- **Goal:** Prove the entire local-first architecture, strict CSP, offline PWA, and Worker pipeline end-to-end with 3 instantly useful tools.
- **Deliverables:**
  1. **Spreadsheet Library Spike (Day 1):** Verify `xlsx-0.20.3.tgz` (SHA-512 + Worker bundling + `.xls`/`.xlsx` parsing) vs `read-excel-file` + `write-excel-file`. Record final choice in `CONTEXT.md` & `TECH_STACK.md`.
  2. **Monorepo scaffold:** `pnpm` workspace, strict `tsconfig.base.json`, Biome, Vitest, Playwright, GitHub Actions CI (`test`, `typecheck`, `lint`, `build`, `audit`, banned-dep grep).
  3. **`@takhti/core` v0.1:** `money.ts`, `dates.ts`, `states.ts`, `rules.ts`, `gstin.ts`, `sales.ts`, `headers.ts`, `csvSafe.ts` + full unit tests.
  4. **`apps/web` Shell:** Touchstone Ledger design tokens, Hub home, category filters, `Cmd+K` command palette, `● 0 uploads · Offline ready` badge, `Rules: FY 2026–27` chip, `FileDropzone`, `ColumnMapper`, virtualized `DataTable`, Cloudflare Pages `_headers` & `_redirects`.
  5. **Tools:** **T01 (Batch GSTIN Inspector)**, **T02 (Sales Register Pre-Flight Linter)**, **T04 (GST Split & Multi-Line Calculator)** + built-in anonymized sample files.
- **Exit Validators (Must All Pass):**
  - `pnpm --filter @takhti/core test` → 100% green
  - `pnpm typecheck && pnpm lint && pnpm --filter @takhti/web build` → clean
  - Initial Hub JS ≤ 120 kB gzipped
  - Playwright E2E: offline reload works, **0 outbound requests** during file run, CSP headers verified
  - `VERDICT: PASS` logged in `CONTEXT.md`

---

## Phase 2 — The Killer Wedge: Reconciliation & Aging (`P1`)

- **Goal:** Ship the two highest-differentiation tools outside heavyweight ERPNext — validated on **real anonymized messy exports**, not just toy CSVs.
- **Entry Gate:** Ideally ≥ 1 real anonymized Purchase Register + 1 real GSTR-2B JSON (and IMS offline Excel if available) checked against `docs/SPEC.md`.
- **Deliverables:**
  1. `@takhti/core` parsers & matchers: `gstr2b.ts` (Zod-validated), `ims.ts`, `normalize.ts`, `matcher.ts`, `summary.ts`, `itc180.ts`, `sec43bh.ts`.
  2. **T05 (Purchase Register ↔ GSTR-2B / IMS Diff Tool):** 6 diff buckets, tolerance/date sliders, IMS deemed-acceptance & CN pending restriction checks, exportable **Action Sheet XLSX/CSV**.
  3. **T06 (180-Day ITC & Sec 43B(h) Aging Checker):** Aging buckets, March 31 FY disallowance flags, ₹ at risk summary, watchlist export.
  4. Saved column-mapping presets (`localStorage`, header names only) + built-in Tally/Zoho mapping hints.
  5. Performance benchmark fixture: 10,000-row diff < 2.5 s in Web Worker.
- **Exit Validators:**
  - Conservation invariant tests pass on all real-world anonymized fixtures
  - 10k-row benchmark passes inside Worker without UI jank
  - Playwright E2E offline & 0-outbound-byte tests pass for T05 & T06

---

## Phase 3 — Paperwork Pack & Everyday Utilities (`P2`)

- **Goal:** Complete the 11-tool suite while keeping initial bundle tiny via lazy routes.
- **Deliverables (ship incrementally, one tool PR at a time):**
  1. **T10 (Tally / Zoho / Excel Column Normalizer)** — reuses `headers.ts`/`dates.ts`/`numbers.ts`.
  2. **T07 (GSTR-1 / GSTR-3B JSON Viewer & Sanity Checker)** — readable flat tabs + multi-sheet XLSX export.
  3. **T08 (Excel/CSV → Batch GST Invoice PDF Pack)** — `pdf-lib` + `qrcode` (UPI) + `fflate` ZIP + `wa.me` 1-click links + safe filename sanitizer + pre-flight T02 gate.
  4. **T09 (Invoice PDF Toolkit)** — merge/split/rotate/watermark + **true destructive raster redaction** via `pdfjs-dist` canvas flatten.
  5. **T11 (MSMED Sec 16 Late-Payment Interest & Reminder)** — editable RBI Bank Rate (default `6.25%`), month-by-month schedule, EN/HI reminder drafts.
  6. **T03 (Offline HSN / SAC Lookup)** — *gated on verifying CBIC source dataset & redistribution rights!*
- **Exit Validators:**
  - Every tool lazy-loads cleanly, works offline, passes Playwright E2E
  - Tool #9 redaction test confirms zero extractable text under redacted rectangles
  - Tool #8 ZIP-slip filename sanitization tests pass

---

## Phase 4 — Open-Source Launch & Community Governance

- **Goal:** Make the repo trustworthy, discoverable, and genuinely easy for Indian devs & CAs to audit and contribute to.
- **Deliverables:**
  1. Deploy production static build on **Cloudflare Pages** (canonical domain + optional GitHub Pages mirror).
  2. Write crisp `README.md`, `LICENSE` (MIT), `CONTRIBUTING.md` (how to add a rule or anonymized fixture), `SECURITY.md`, issue templates (`Report Export Quirk`, `Statutory Rule Update`).
  3. Publish `@takhti/core` to npm (MIT, with provenance / changelog) if external devs want it.
  4. Add **"Verify Privacy Offline"** guide + rule snapshot changelog page.
  5. Quiet practitioner sharing: share directly with the CAs/traders/freelancers from Phase 0 + post concisely in developer/accounting communities focusing on **T05 (GSTR-2B/IMS Diff)** and **zero-upload verification** (not clickbait hype!).

---

## Phase 5 — Optional Developer Layer (`P3` — Post-v1 Demand Only)

- Only build if users ask for it after Phase 4:
  - **`takhti` CLI** (`npx takhti lint sales.csv`, `npx takhti reconcile books.xlsx gstr2b.json`)
  - **Local MCP Server** (zero cloud calls, inspired by `jellykit.net`'s engineering ergonomics) exposing `@takhti/core` tools to local AI/automation workflows
  - **Multilingual UI labels** (Hindi / Marathi / Gujarati / Tamil — rules & exports remain statutory English terms)
