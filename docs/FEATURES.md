# FEATURES.md — Complete Feature Catalog & Priority Matrix

> **Scope Discipline:** 11 focused, deterministic tools across 3 clusters + 1 shared shell. Every tool runs 100% client-side with zero uploads.
> **Priority Legend:**
> - **P0 (Milestone 1):** Ship first — fast, crisp core utility + proves architecture & CSP.
> - **P1 (Milestone 2):** The highest-differentiation wedge (reconciliation & aging).
> - **P2 (Milestone 3):** Everyday document pack & power-user utilities.
> - **P3 (Optional Phase 5):** Developer CLI / local MCP wrapper over `@takhti/core`.
> - **OUT:** Explicitly rejected (see [PRD.md](PRD.md#explicit-non-goals)).

---

## Shared App Shell (P0)

| Feature | Summary |
| :--- | :--- |
| **Hub Grid & Category Filters** | Clean card grid grouped into *Pre-Flight*, *Reconcile & Aging*, and *Paperwork*. Instant keyword search + recent tools (stored locally). |
| **Command Palette (`Cmd/Ctrl + K`)** | Jump straight to any tool, sample fixture, or rule reference from keyboard. |
| **Live Privacy & Offline Badge** | Persistent status pill showing *"0 uploads · Offline ready"* (live Service Worker state) + link to CSP/verification guide. |
| **Rule Snapshot Badge** | Displays exact `RULE_SNAPSHOT_DATE` (e.g., `Rules: FY 2026–27 · 2026-12-31`) on every tool. |
| **Built-in Anonymized Samples** | One-click *"Try with sample file"* button on every file tool so first-time visitors see value in 2 seconds without hunting for a spreadsheet. |
| **Saved Column Mappings** | Optional `localStorage` persistence of *column-header mappings only* (never saves invoice data or GSTINs by default!). |
| **Keyboard-Accessible Results Table** | Virtualized table (handles 10k–100k rows smoothly), severity filter chips, search, column sort, expandable row explanation with `TKT-*` rule link. |

---

## Cluster 1 — Pre-Flight & Validation

| ID | Tool Name | Priority | Input | Processing / Key Rules | Output |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **T01** | **Batch GSTIN Inspector** | **P0** | Paste list (newline/comma) or drop CSV/XLSX | `TKT-GSTIN-001..005`: 15-char shape, valid state code (incl. `26`, `38`, `97`, `99`; rejects discontinued `25`), PAN extract + entity-type 4th char (`C`/`P`/`H`/`F`/`T`/etc.), Mod-36 checksum, duplicate detection. | Annotated table + summary counts + safe CSV/XLSX export + direct `gst.gov.in` lookup link per row. |
| **T02** | **Sales Register Pre-Flight Linter** | **P0** | CSV/XLSX sales register + supplier state/GSTIN + turnover tier (`≤₹5 Cr` / `>₹5 Cr`) | `TKT-INV-001..006`, `TKT-POS-001`, `TKT-HSN-001`, `TKT-TAX-001..002`: serial ≤16 chars & allowed charset, duplicate/gap detection, date FY check, PoS vs `CGST+SGST`/`IGST` tax head, mandatory Rule 46 fields (incl. ₹50k B2C address rule), HSN digit length (4/6/8), tax/rounding math tolerance. | Grouped findings (*Error / Warning / Info*) with plain-English fix + clean summary PDF + formula-safe XLSX/CSV error report. |
| **T03** | **Offline HSN / SAC Lookup** | **P2** | Search text or 2–8 digit code | Fast local prefix/substring search over bundled CBIC HSN/SAC dataset (with source date & chapter). *Requires Phase 0 source/license check.* | Instant results + copy code + chapter context + source-date stamp. |
| **T04** | **GST Split & Multi-Line Calculator** | **P0** | Interactive form (tax-inclusive or exclusive, qty, unit price, discount, GST rate, cess, supplier & PoS state) | Exact paisa-integer arithmetic (zero float drift!), intra-state CGST+SGST (50/50 split) vs inter-state IGST, optional Indian numbering words (*lakhs/crores*). | Live breakdown table + shareable copy text + export line-item CSV. |

---

## Cluster 2 — Monthly Reconciliation & Compliance Aging *(Killer Wedge)*

| ID | Tool Name | Priority | Input | Processing / Key Rules | Output |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **T05** | **Purchase Register ↔ GSTR-2B / IMS Diff Tool** | **P1** | Purchase Register (CSV/XLSX) + GSTR-2B JSON (`docdata.b2b`/`cdnr`) **or** IMS Excel/CSV/JSON | Invoice-number normalization (`INV/26-27/0042` → `0042`), configurable tolerance (`₹1` / `₹5` / `₹10`, date window), exact + supplier-GSTIN-scoped tolerant matching, `TKT-REC-001..005`, `TKT-IMS-001..003` (deemed-acceptance warning, credit-note pending restriction checks). | 6 clear buckets: *Matched*, *Matched (Minor Tolerance)*, *Value / Tax-Head Mismatch*, *Missing in Books*, *Missing in Portal*, *Duplicate / Ambiguous*. Exportable **Action Sheet (`Accept / Reject / Pending`)** XLSX/CSV + summary sheet for CA. |
| **T06** | **180-Day ITC & Sec 43B(h) Aging Checker** | **P1** | Payables CSV/XLSX (invoice date, acceptance date, due date, paid date/status, amount, ITC claimed, Udyam class `Micro`/`Small`/`Medium`/`Unknown`, written agreement flag) + "As of" date (default today or March 31) | `TKT-AGE-001` (180-day unpaid ITC reversal clock from invoice date; warns at 150d / flags at ≥180d), `TKT-AGE-002` (Sec 43B(h): 15d no agreement / max 45d with agreement from acceptance date; Micro & Small only; highlights overdue items unpaid as of March 31 FY cutoff). | Color-coded aging buckets + ₹ at risk (tax/ITC & expense disallowance) + prioritized payment watchlist CSV/XLSX. |
| **T07** | **GSTR-1 / GSTR-3B JSON Viewer & Sanity Checker** | **P2** | GST portal JSON (GSTR-1, GSTR-2B, or GSTR-3B) | Schema-aware flat table conversion + basic cross-table sanity checks (e.g., B2B/CDNR sums vs summary totals, tax-head consistency). | Readable tabs + one-click flat Excel/CSV export (handles multi-sheet workbooks). |

---

## Cluster 3 — Everyday Paperwork

| ID | Tool Name | Priority | Input | Processing / Key Rules | Output |
| :--- | :--- | :---: | :--- | :--- | :--- |
| **T08** | **Excel/CSV → Batch GST Invoice PDF Pack** | **P2** | Validated sales CSV/XLSX + seller profile (stored optionally in `localStorage` with clear "Clear Data" button) + optional UPI ID | Runs T02 pre-flight checks *first* (blocks export only on hard errors, or user override with watermark `"DRAFT"`), generates crisp A4 Tax Invoice PDFs locally via `pdf-lib` (optional static UPI QR), bundles in `JSZip`. | ZIP of named PDFs (`INV-001.pdf`) + optional `wa.me` 1-click dispatch sheet (zero WhatsApp API!). |
| **T09** | **Invoice PDF Toolkit** | **P2** | 1 or more local PDF files | Merge, split by page range, rotate, stamp watermark (`COPY`, `PAID`, `DUPLICATE`, `DRAFT`), and **true raster/box redaction** *(note: flatten redacted pages so underlying text isn't copyable!)* for sharing bills with banks/CAs. | Processed PDF download (100% local `pdf-lib` + `pdfjs-dist`). |
| **T10** | **Tally / Zoho / Excel Column Normalizer** | **P2** | Messy CSV/XLSX (multiple header offset rows, merged title rows, `DD.MM.YYYY` / Excel serial dates, trailing whitespace, Indian comma numbers `1,25,000.50`) | Header row auto-detector, date parser, number cleaner, duplicate row merger/flagger, column mapper. | Clean UTF-8 CSV / XLSX ready for Tally/Zoho/T02/T05. |
| **T11** | **MSMED Sec 16 Late-Payment Interest & Reminder** | **P2** | Principal, invoice/acceptance date, agreed credit days (≤45 or 15), payment/as-of date, **editable RBI Bank Rate** (default `6.25%` as of Dec 2026 → `18.75%` p.a.) | Exact monthly-rest compounding per Sec 16 (`3 × RBI Bank Rate`, day-fraction handling documented in `SPEC.md`). Generates polite, firm, or formal reminder text (EN + HI templates). | Month-by-month compounding schedule CSV/PDF + copyable WhatsApp/Email reminder text. |

---

## Optional Developer Layer (P3 — Phase 5)

- **CLI (`npx takhti lint sales.csv`, `npx takhti reconcile books.xlsx gstr2b.json`)** wrapping `@takhti/core`
- **Optional Local MCP Server** (inspired by `jellykit.net` engineering ergonomics) exposing pure local deterministic functions to coding/CA agents — zero cloud calls.

---

## Explicitly Out-of-Scope Features (`OUT`)

| Feature | Reason Excluded |
| :--- | :--- |
| Cloud accounts / user auth / database sync | Breaks zero-upload promise & adds hosting/security liability. |
| Automated WhatsApp Business API sending | Costs money, requires Meta verification, risks bans; use `wa.me` links instead. |
| Photo/handwritten bill OCR | Error-prone on messy Indian slips; violates deterministic-trust standard. |
| Bank API / Account Aggregator / UPI auto-match | Requires regulated intermediary, backend keys, and user consent servers. |
| Live GSTN active/cancelled GSTIN lookup | Requires backend GSP proxy & API keys; link out to official portal instead. |
| AI/LLM tax advice or HSN guessing | Unacceptable hallucination risk on compliance fields. |
| Double-entry bookkeeping / inventory / payroll | Already covered by ERPNext/`india-compliance`, Zoho Free, and TallyPrime. |
