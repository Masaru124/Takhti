# RESEARCH.md — Deep Research Dossier & `msme` Audit

> **Last Verified:** 2026-12-31
> **Rule:** Every factual claim below is sourced from public documentation/web checks or explicitly marked as unverified. This file also preserves the anti-sycophancy audit of [../msme](../msme).

---

## 1. JellyKit Deep Dive & Origin (Why It Worked & What It Actually Is)

### Domain Disambiguation (Important Catch)
Multiple independent sites share the "JellyKit" name after the original viral explosion:

| Domain / Project | Operator | Facts |
| :--- | :--- | :--- |
| **`jellykit.site`** *(Original)* | **Abhinav Jha** (`@AbhinavXJ`), Indian software engineer (VIT grad) | Built ~540+ client-side tools in days with AI-assisted coding. Launched on X with *"College students, thank me later"* → **65M+ views, 1M+ bookmarks**, millions of users in days. |
| **`jellykit.net`** *(User reference)* | **Jellykit Engineering** (launched Dec 3, 2026) | Independent, zero-ad browser-local workbench (not affiliated with the original). Adds strict CSP transparency, reproducible benchmarks, and public MCP endpoints (`/api/mcp`, `mcp.jellykit.net`). |
| **`jellykit.dev`** | Independent operator | Explicitly disclaims affiliation with the original. |
| **`OpenJellyKit`** (`openjellykit.com`) / mirrors | Open-source community | MIT-licensed offline-first/PWA alternatives inspired by the same browser-local pattern. |

### Key Operational Lessons from JellyKit
1. **Why users loved it:** Zero uploads (WebAssembly, Canvas, Web Crypto, `PDF.js`, `PDF-lib`, `JSZip`, Web Workers), strict CSP headers (verifiable by turning off Wi-Fi), zero logins, zero programmatic ads, zero watermarks.
2. **Infrastructure lesson:** `jellykit.site`'s sudden spike overwhelmed/paused its **Vercel** workspace, forcing an emergency migration to **Cloudflare**. → **Takhti starts on Cloudflare Pages (static edge) from day one.**
3. **Copycat/trust lesson:** Viral web tools get cloned across `.site`/`.net`/`.dev`/`.io` and even unofficial meme coins immediately. → **Takhti keeps one canonical MIT GitHub repo, one canonical domain, strict CSP, and transparent build info.**
4. **Sponsor/ethos lesson:** Jha reportedly received high offers from crypto casinos and adult accounts and publicly rejected them to keep trust intact. (Takhti is open-source, no ads planned.)

### Where the JellyKit Analogy *Breaks* for Indian GST / MSMEs
- **Breadth vs. Depth:** Students bookmark 540 generic tools. MSMEs/CAs have **~10 recurring monthly jobs** and high distrust of bloated interfaces. **11 sharp, tested tools > 500 shallow ones.**
- **Error cost:** A slightly worse JPEG compression costs nothing. A wrong GST head, HSN length, or IMS action rule can cause real compliance pain. **Deterministic, cited, unit-tested logic > vibe-coded speed.**
- **Distribution:** *"MSMEs, thank me later"* won't mirror *"College students, thank me later"* virally on X. Real adoption comes from **solving one ugly monthly file problem** (especially GSTR-2B/IMS diffs and sales register lint) and earning trust via CA/practitioner sharing.

---

## 2. Existing Open-Source & Commercial Landscape

### Open-Source Tools (Do Not Reinvent)
| Project | License / Stack | What It Already Covers | Why Takhti Still Has a Gap |
| :--- | :--- | :--- | :--- |
| **`resilient-tech/india-compliance`** | GPL v3 · Frappe / ERPNext | Full IMS actions, GSTR-2A/2B reconciliation, GSTR-1/3B, e-invoicing, e-way bills | Heavyweight ERP; requires Frappe bench, server hosting, and ERP migration. |
| **`Gorupa/india-validators`** | MIT · Zero-dep JS | Client-side GSTIN/PAN/IFSC/UPI format & checksum validation | Tiny developer library; no end-user UI, spreadsheet linting, or reconciliation. |
| **`Prajwalraut29/india-gst-data`** | JS / npm | Offline GSTIN validation, state/PAN extract, basic limits | Developer reference data only. |
| **`karthi-21/hsn-gst-demo`** | Web demo | Client-side HSN/SAC lookup, rate calc, basic invoice builder | Demo utility; no GSTR-2B/IMS diff, aging, or batch linting. |
| **`IamRamgarhia/Free-GST-Billing-Software`** / **`nikhilb2/simple-invoicing-free-gst-billing-software`** / **`shabanraza/gst-accounting-software`** | Self-hosted PWAs / Docker / full-stack | Billing, inventory, ledgers, Tally alternatives | Require running/adopting a full billing system — high switching cost. |

**Takhti's empty slot:** Between tiny npm validators and heavyweight ERPNext/billing suites — a **zero-install, drop-your-existing-Tally/Zoho/Excel-files browser workbench** for checking, reconciling, aging, and packaging GST paperwork **without switching accounting software**.

### Commercial Incumbents (Price Reality Check)
| Product | Verified Pricing (ex-GST unless noted) | Role |
| :--- | :--- | :--- |
| **Zoho Books Free** | ₹0 permanently under ₹25L turnover (1 user + 1 accountant, 1,000 invoices/yr, GST filing, bank rec) | Free baseline for micro-firms; Paid Standard starts at ₹749/mo (annual) / ₹899/mo (monthly). |
| **TallyPrime Silver** | Lifetime ₹22,500 + GST (₹26,550 incl.) · **Rental ₹750/mo or ₹8,100/yr + GST** (₹9,558 incl.) · TSS renewal ₹4,500/yr + GST | CA/accountant standard. Gold lifetime ₹67,500 + GST. |
| **Vyapar Silver / myBillBook Plus** | ~₹4,399/yr / ~₹3,490/yr *(from `msme`; not independently re-quoted here)* | Phone-first shop billing. |
| **CA / Tax Practitioner Retainer** | Monthly fee (varies by city/volume) | **The true default incumbent** for GST/IMS anxiety. |

---

## 3. Anti-Sycophancy Audit of Original [../msme](../msme) Memo

| Claim in `msme` | Finding After Verification | Action Taken in Takhti Docs |
| :--- | :--- | :--- |
| *"Section 74 carries a 100% penalty equal to the tax demanded"* / *"₹25,000 penalty waiting for a GST notice"* | **Stale & overstated for ordinary typos.** Under **Section 74A** (Finance (No. 2) Act, 2024; FY 2024–25 onward), 100% penalty applies only to **fraud/wilful misstatement/suppression**. Non-fraud errors = 10% or ₹10,000, and **₹0 penalty** if tax+interest paid before SCN or within 60 days. | Corrected in PRD, SPEC, and UI copy (calm, factual citations; zero scare tactics). |
| *"Wrong tax-head (CGST/SGST vs IGST) forces paying IGST again and claiming refund"* | Missing crucial relief: **Section 77 (CGST Act) / Section 19 (IGST Act)** grants **no interest** on the corrected payment and a 2-year refund window from date of *correct* payment, including self-discovered mistakes (**Circular 162/18/2021-GST**). | Cited accurately in rule `TKT-POS-001` messaging. |
| *"MSMED 45-day rule enforcement is weak"* | Omits **Section 43B(h)** of the Income Tax Act (disallows buyer tax deduction past March 31 for overdue Micro/Small supplier dues — 45 days w/ agreement, 15 days without; no grace period up to ITR filing). | Built into Tool #6 (Aging Checker) & Tool #11 (Sec 16 interest). |
| *"TallyPrime costs ₹22,500+ GST — overkill"* | Omits **Silver Rental** (₹750/mo or ₹8,100/yr + GST). | Corrected in landscape table above. |
| *Razorpay Fix My Itch score 67.5/100* | AI-NLP index (Frequency 9, Severity 7, TAM 7, Whitespace 6) from a Razorpay microsite — **not** willingness-to-pay proof. | Treated as directional signal only. |
| *Tally 15–22 hrs/wk manual accounting* | Vendor marketing research promoting Tally automation. | Do not cite as neutral fact in README/UI. |
| *India SME Forum ₹1.5L/yr IMS cost* | Lobbying press estimate advocating phased rollout — not a typical 15-invoice/mo shop's actual spend. | Do not cite as universal cost. |
| *Internal contradiction: 9/10 trust + duplicate entry vs new middleman app* | Proposing WhatsApp→new app→CA Tally *adds* duplicate entry unless it works purely on existing files. | Resolved by making Takhti **file-in / clean-file-out**, zero lock-in. |
| *WhatsApp Business API + OCR + Account Aggregator bank check* | Introduces Meta approval/cost/ban risk, OCR hallucination liability, and AA regulatory/consent backend requirements. | **Explicitly cut** from Takhti. Replaced with zero-API `wa.me` links and local file workflows. |

---

## 4. Verified Statutory & Technical Facts (Snapshot: 2026-12-31)

### A. GSTIN Structure & Mod-36 Checksum
- 15 characters: `[1-2] State Code` + `[3-12] PAN` + `[13] Entity Code (1–9, A–Z)` + `[14] Default 'Z' (normal taxpayers; note special UIN/TDS/TCS variants exist — check regex carefully)` + `[15] Mod-36 Checksum`.
- Exact character set `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ` (`0–35`), alternating weights `1` (even 0-based index) and `2` (odd 0-based index), base-36 digit sum `floor(p/36) + (p % 36)`, check index `(36 - (total % 36)) % 36`.
- Key special state codes: **`26`** (merged Dadra & Nagar Haveli and Daman & Diu; `25` discontinued), **`38`** (Ladakh), **`97`** (Other Territory), **`99`** (Centre Jurisdiction).
- **Hard limit:** Offline validation proves mathematical structure only — **not** whether the taxpayer is Active, Suspended, or Cancelled.

### B. Rule 46 Mandatory Invoice Fields & HSN Digits
- 16 mandatory elements under Rule 46, CGST Rules 2017 (consecutive serial ≤16 chars using only alphanumerics, `-`, `/`; unique per FY; recipient name/address/state for unregistered B2C if value ≥ ₹50,000; UQC; RCM flag; signature exempted on valid IRN+QR e-invoices).
- **HSN/SAC length (Notification 78/2020-CT & portal Table 12 checks):**
  - Preceding FY AATO **≤ ₹5 Cr**: **4-digit** mandatory for B2B; optional for B2C.
  - Preceding FY AATO **> ₹5 Cr**: **6-digit** mandatory for B2B **and** B2C.
  - **Exports / Imports**: **8-digit** HSN mandatory regardless of turnover.
- E-invoicing (IRN + QR) threshold: AATO > **₹5 Cr** in any preceding FY from 2017–18 onward.

### C. Section 74A (FY 2024–25 Onward) & Section 77/19
- **FY up to 2023–24:** Sec 73 (non-fraud) / Sec 74 (fraud) remain active.
- **FY 2024–25+:** **Sec 74A** unifies procedure (42-month SCN limit from annual return due date; 12-month order window + max 6m extension; no SCN if total tax < ₹1,000). Non-fraud penalty = 10% or ₹10,000 (₹0 if paid pre-SCN or within 60 days). Fraud penalty = 100% (reduced 15%/25%/50% for early settlement).
- **Sec 77 (CGST) / Sec 19 (IGST):** Wrong tax-head payment rectified with **no interest**; 2-year refund claim (Rule 89(1A)) from date of correct payment.

### D. IMS (Invoice Management System) & GSTR-2B
- Actions: **Accept (`A`)**, **Reject (`R`)**, **Pending (`P`)**, or **No Action (Deemed Accepted)** — flows into GSTR-2B around the 14th / locked once **GSTR-3B is filed** (editable multiple times until GSTR-3B filing).
- **Credit note rules (updated framework):** Original credit notes & qualifying amendments may be kept **Pending for up to 1 tax period** (deemed accepted if still unactioned after the allowed subsequent period). Partial ITC reversal supported on acceptance. **Pending is disallowed** for: (1) already-rejected original CNs, (2) upward amendments of CNs, (3) downward amendments where the original CN was rejected.
- **GSTR-2B JSON top-level shape:** `{ gstin, rtnprd, version, gendt, data: { itcsumm: { itcavl: { nonrevsup, revsup } }, docdata: { b2b: [{ ctin, trdnm, supfildt, supprd, inv: [...] }], cdnr: [{ ctin, trdnm, nt: [...] }], isd?, impg?, imps? } } }`.

### E. MSMED Act Sec 15/16 & Income Tax Sec 43B(h)
- **Sec 15 payment timeline:** Written agreement → agreed date **max 45 days** from acceptance/deemed acceptance; no written agreement → **15 days**.
- **Sec 43B(h) (Micro & Small only — Medium excluded; verify Udyam class):** Unpaid overdue sums past March 31 are **disallowed** for that FY (no grace period up to ITR filing); deductible only in the FY actually paid.
- **Sec 16 interest:** **3× RBI Bank Rate**, compounded with **monthly rests**, non-deductible expense.
- **Verified RBI Bank Rate (2026-12-31):** **6.25%** → statutory rate = **18.75% p.a.** compounded monthly (~20.4% effective annual). *(History verified: 5.50% eff. Dec 5, 2025; 5.75% eff. Oct 7, 2026; 6.25% current as of Dec 2026 — keep rate **user-editable** in UI with dated default!)*
- *(Unverified nuance to check with a CA in Phase 0: exact applicability nuances of Sec 43B(h) to wholesale/retail traders registered under Udyam — surface as an informational checkbox, never an automated legal ruling.)*

### F. Spreadsheet Library Security Research
- **SheetJS `xlsx@0.18.5` on npm:** Frozen since March 2022; persistent HIGH CVEs (**CVE-2023-30533** Prototype Pollution, **CVE-2024-22363** ReDoS ≤0.20.1). **Banned from Takhti's `package.json`.**
- **SheetJS `0.20.3` from `cdn.sheetjs.com`:** Fixes those npm-frozen CVEs, but requires URL tarball install (pin exact hash/vendored checksum in lockfile).
- **ExcelJS `≤4.4.0`:** Heavy browser bundle with Node polyfills + upstream 2026 CVEs (**CVE-2026-78207** Prototype Pollution, **CVE-2026-128342/343** DoS/path traversal).
- Full engineering decision documented in [TECH_STACK.md](TECH_STACK.md).
