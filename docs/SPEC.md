# SPEC.md — Deterministic Rule & Algorithm Specification

> **Rule Snapshot Date:** `2026-12-31` (`FY 2026–27`)
> **Invariant:** Every rule in `@takhti/core` MUST match its `TKT-*` ID, logic, severity, and citation below. Zero probabilistic/LLM logic permitted.

---

## 1. Numeric & Date Parsing Primitives

### 1.1 Money (`parseRupeesToPaisa`)
- Strip leading/trailing whitespace, `₹`, `Rs.`, `Rs`, `INR` (case-insensitive), and commas (including Indian grouping `1,25,000.50`).
- Handle accounting parentheses `(1,250.00)` → `-125000` paisa, and trailing `Cr`/`Dr` markers via explicit caller sign mode (never guess silently!).
- Parse integer & fractional decimal strings directly into integer paisa using string manipulation (NO `parseFloat(x) * 100`).
- If > 2 fractional digits appear (e.g. `100.125`), round half-up to nearest paisa **and** emit an `info` note where exact precision matters.

### 1.2 Dates (`parseIndianDate`)
- Return timezone-free ISO `YYYY-MM-DD` (never `new Date("25-11-2026")`, which fails or shifts days in UTC!).
- Accepted unambiguous formats (in priority order):
  1. `YYYY-MM-DD`
  2. `DD-MM-YYYY`, `DD/MM/YYYY`, `DD.MM.YYYY`
  3. `DD-MMM-YYYY` / `DD MMM YYYY` (e.g. `14-Dec-2026`)
  4. Excel serial integer (1900 epoch with Lotus 1-2-3 leap-year offset correction: `serial >= 60 ? serial - 2 : serial - 1` from `1900-01-01`).
- Ambiguous `MM/DD/YYYY` (when both parts ≤ 12): assume **Indian `DD/MM/YYYY`** default, clearly noted in the column mapper preview!
- Reject impossible dates (`31-02-2026`, `29-02-2025`) → return `null` + emit parsing `error`.

### 1.3 Financial Year Utility
- Indian FY runs **April 1 → March 31**: `2026-04-01` through `2027-03-31` = `FY 2026-27`.
- **Penalty statute selector** (used in explanatory copy only):
  - `FY <= 2023-24` → Sections 73 / 74 CGST Act.
  - `FY >= 2024-25` → **Section 74A** CGST Act (Finance (No. 2) Act, 2024).

---

## 2. GST State Codes (`packages/core/src/constants/states.ts`)

Include all valid 2-digit GST codes (`01`–`38` excluding discontinued `25`, plus `97` Other Territory and `99` Centre Jurisdiction). Explicitly flag:
- `25` → Error: *Discontinued code (Daman & Diu merged with Dadra & Nagar Haveli into code `26` in Jan 2020).*
- `26` → Dadra and Nagar Haveli and Daman and Diu.
- `38` → Ladakh.
- `97` → Other Territory.
- `99` → Centre Jurisdiction (e.g., OIDAR / non-resident entities).

---

## 3. GSTIN Rules (`TKT-GSTIN-*`, Tool T01 + reused in T02/T05)

### Mod-36 Checksum Algorithm
```text
CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"  // index 0..35
SHAPE   = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z][A-Z0-9][0-9A-Z]$/

for i = 0..13:
  val     = CHARSET.indexOf(g[i])
  weight  = (i % 2 === 0) ? 1 : 2
  product = val * weight
  total  += Math.floor(product / 36) + (product % 36)

expected = CHARSET[(36 - (total % 36)) % 36]
valid    = (g[14] === expected)
```
> *Note:* Position 14 is usually `Z` for normal taxpayers; allowing `[A-Z0-9]` avoids false rejections of rare special-case registrations, while flagging non-`Z` as `info` (`TKT-GSTIN-005`).

| Rule ID | Severity | Condition | Message / Citation |
| :--- | :---: | :--- | :--- |
| `TKT-GSTIN-001` | `error` | Length ≠ 15 or fails `SHAPE` regex (after trim + uppercase) | Invalid GSTIN structure (expected 15 alphanumeric chars). |
| `TKT-GSTIN-002` | `error` | First 2 digits not in valid GST state list (or `25`) | Invalid or discontinued GST state code (use `26` for DNH & DD). |
| `TKT-GSTIN-003` | `error` | 4th char of PAN (index 5 of GSTIN) not in valid holder set (`C,P,H,F,A,T,B,L,J,G`) | Unusual/invalid PAN holder type character. *(Warn/error toggle for rare cases; default `warning` to avoid false positives.)* |
| `TKT-GSTIN-004` | `error` | Char 15 ≠ computed Mod-36 check digit | Checksum mismatch — likely typo (expected `X`, got `Y`). |
| `TKT-GSTIN-005` | `info` | Char 14 ≠ `'Z'` | Non-standard 14th character (normal taxpayers use `Z`; verify if special entity/TDS/TCS/UIN). |
| `TKT-GSTIN-006` | `warning` | Duplicate GSTIN appears ≥ 2 times in batch (T01) | Duplicate GSTIN in uploaded list (shows row numbers). |

**Mandatory UI Note:** *"Offline check validates structure and Mod-36 checksum only — verify active/cancelled status on gst.gov.in."*

---

## 4. Sales Register Pre-Flight Rules (`TKT-INV-*`, `TKT-POS-*`, `TKT-HSN-*`, `TKT-TAX-*`, Tool T02)

| Rule ID | Severity | Condition | Citation |
| :--- | :---: | :--- | :--- |
| `TKT-INV-001` | `error` | Invoice number blank or length > 16 chars | CGST Rule 46(b) |
| `TKT-INV-002` | `error` | Invoice number contains chars outside `[A-Za-z0-9/-]` | CGST Rule 46(b) |
| `TKT-INV-003` | `error` | Duplicate `(invoiceNumber, docType, fy)` within same register | CGST Rule 46(b) |
| `TKT-INV-004` | `warning` | Missing integer sequence gap inside same prefix series (e.g., `INV-101`, `INV-103` → `102` missing) | CGST Rule 46(b) / GSTR-1 Table 13 |
| `TKT-INV-005` | `error` | Missing/invalid invoice date, or date falls outside selected FY | CGST Rule 46(c) |
| `TKT-INV-006` | `warning` | Unregistered B2C invoice with `invoiceValue ≥ ₹50,000` missing recipient name/address/state code | CGST Rule 46(e) |
| `TKT-INV-007` | `warning` | Missing required Rule 46 field (description, quantity/UQC for goods, RCM flag) | CGST Rule 46 |
| `TKT-INV-008` | `info` | Turnover tier `> ₹5 Cr` & B2B invoice has no IRN indicator | E-invoicing mandate (AATO > ₹5 Cr) |
| `TKT-POS-001` | `error` | **Intra-state** (`supplierState === posState`, non-SEZ/non-export) charges `IGST > 0`, OR **Inter-state** (`supplierState !== posState` / SEZ / Export) charges `CGST > 0` or `SGST > 0` | Sec 7/8 IGST Act; relief note: **Sec 77 CGST / Sec 19 IGST** (no interest on corrected payment; 2-yr refund) |
| `TKT-POS-002` | `error` | Both `IGST > 0` AND (`CGST > 0` or `SGST > 0`) on same invoice line/summary | Invalid mixed tax head |
| `TKT-POS-003` | `warning` | `CGST !== SGST` (delta > ₹0.01) | CGST/SGST must split equally |
| `TKT-HSN-001` | `error` | HSN/SAC missing or too short: `≤₹5 Cr` B2B requires ≥4 digits; `>₹5 Cr` B2B & B2C requires ≥6 digits; Export/Import requires 8 digits | Notification 78/2020-CT & Rule 46(g) |
| `TKT-TAX-001` | `error` | `taxableValue + totalTax` differs from `invoiceValue` by > `₹1.00` (configurable rounding tolerance) | Arithmetic mismatch |
| `TKT-TAX-002` | `warning` | When `rateBps` provided: computed `roundHalfUp(taxableValue * rateBps / 10000)` differs from `cgst+sgst+igst` by > `₹1.00` | Rate/amount mismatch |
| `TKT-TAX-003` | `info` | Negative taxable/tax value on a `INV` row (suggest `CRN` / Credit Note) | Document type sanity |

*Rule note on `TKT-TAX-001` / `TKT-INV-003`:* Never falsely trigger duplicate invoice errors when multiple **line items** share the same invoice number! Group by `(normalizedDocNumber, docType, fy)` when the input format is line-item level (explicit toggle in T02: **"One row per invoice"** vs **"Multiple line items per invoice"**).

---

## 5. Invoice Number Normalization & GSTR-2B / IMS Reconciliation (`TKT-REC-*`, `TKT-IMS-*`, Tool T05)

### 5.1 Invoice Number Normalizer (`normalizeInvoiceNumber`)
Run deterministically on both `BOOKS` and `PORTAL` invoice numbers (keep raw string untouched for display & export!):
1. Uppercase & trim; collapse whitespace.
2. Remove punctuation separators: `/`, `\`, `-`, `_`, `.`, spaces.
3. Optional (`stripFinancialYearPrefix`, default ON): remove embedded FY patterns like `202627`, `202526`, `2627`, `2526`, `FY2627`, `FY202627` **only when separated by delimiters** in the raw string (e.g., `INV/26-27/0042` → strip `26-27`, never corrupt an invoice literally numbered `2627`!).
4. Optional (`ignoreLeadingZeros`, default ON): strip leading zeros inside numeric segments (`INV00042` → `INV42`).
5. Also expose a `numericTail` secondary key (`42`) **only** for Pass 3 tolerant matching inside the **same `supplierGstin`**.

### 5.2 Multi-Pass Matching Algorithm (Always Scoped by `supplierGstin` + `docType`)
Never cross-match an Invoice (`INV`) with a Credit Note (`CRN`) or Debit Note (`DRN`)! Never match across different supplier GSTINs!

- **Pre-step (Duplicate detection):** Flag any duplicate `(supplierGstin, docType, rawDocNumber)` within `BOOKS` or within `PORTAL` first (`TKT-REC-005` → `AMBIGUOUS_OR_DUPLICATE`).
- **Pass 1 — Exact Match:** Match on `(supplierGstin, docType, trimmedUpper(docNumber))`.
- **Pass 2 — Normalized Key Match:** Unmatched items match on `(supplierGstin, docType, normalizedDocNumber)` — requires unique 1:1 match.
- **Pass 3 — Tolerant Match (flagged explicitly!):** Unmatched items within same `(supplierGstin, docType)` where `|books.invoiceValue - portal.invoiceValue| <= amountTolerancePaisa` AND `|daysBetween(books.docDate, portal.docDate)| <= dateToleranceDays` AND `books.numericTail === portal.numericTail` (only if unique 1:1; multiple candidates go to `AMBIGUOUS_OR_DUPLICATE`).

### 5.3 Bucket Classification for Matched Pairs
Let `taxDelta = |books.totalTax - portal.totalTax|` and `valDelta = |books.invoiceValue - portal.invoiceValue|`:
1. If `igst`/`cgst+sgst` heads disagree (e.g., books booked `CGST+SGST` > 0 while portal has `IGST` > 0) → **`TAX_HEAD_MISMATCH`** (`TKT-REC-003`).
2. Else if `valDelta === 0 && taxDelta === 0 && docDate === docDate` → **`MATCHED`**.
3. Else if `valDelta <= amountTolerancePaisa && taxDelta <= amountTolerancePaisa` → **`MATCHED_TOLERANCE`**.
4. Else → **`VALUE_MISMATCH`** (`TKT-REC-002`).
5. Unmatched `PORTAL` → **`MISSING_IN_BOOKS`** (`TKT-REC-004`).
6. Unmatched `BOOKS` → **`MISSING_IN_PORTAL`** (`TKT-REC-001`).

### 5.4 IMS Action Suggestions & Credit Note Guardrails (`TKT-IMS-*`)
| Bucket / Condition | Suggested IMS Action | Rule / Note |
| :--- | :---: | :--- |
| `MATCHED` or `MATCHED_TOLERANCE` (`itcAvailable !== 'N'`) | `A` (Accept) | Safe mechanical match — verify actual receipt of goods/services & Sec 16/17 eligibility before filing. |
| `MISSING_IN_BOOKS` (present on portal, absent in books) | `P` (Pending) | `TKT-IMS-001`: **Deemed-acceptance warning!** If left as *No Action*, it flows into GSTR-2B automatically. |
| `VALUE_MISMATCH` or `TAX_HEAD_MISMATCH` | `P` or `R` (Review) | Do not auto-accept; request supplier amendment or reject if invalid. |
| **Credit note pending check (`TKT-IMS-002`)** | Blocks `P` suggestion | Under updated IMS rules, **Pending is disallowed** when: (a) original CN was already rejected, (b) record is an upward CN amendment, or (c) downward CN amendment where original CN was rejected. |
| **Credit note 1-period limit (`TKT-IMS-003`)** | Warning | Original CN / qualifying amendment kept `Pending` beyond **1 subsequent tax period** becomes **deemed accepted**. |

> **Important:** Suggestions are *drafts for user/CA review* — exported as an Action Sheet CSV/XLSX; Takhti never uploads actions to the GST portal.

---

## 6. Aging & Interest Calculations (Tools T06 & T11)

### 6.1 180-Day ITC Reversal (`TKT-AGE-001`, CGST Sec 16(2) second proviso / Rule 37)
- Applies when `amountUnpaid > 0` and `itcClaimed > 0`.
- `itc180DueDate = addDays(invoiceDate, 180)`.
- `daysSinceInvoice = diffDays(asOfDate, invoiceDate)`.
- Status:
  - `daysSinceInvoice >= 180` → **`OVERDUE_REVERSAL_DUE`** (error)
  - `150 <= daysSinceInvoice < 180` → **`APPROACHING`** (warning)
  - `< 150` → **`OK`**
- *Note:* Include proportional note when partially paid (only unpaid portion triggers proportional reversal; v1 computes exact unpaid ratio when `invoiceValue` is also mapped).

### 6.2 Section 43B(h) MSME Payment Rule (`TKT-AGE-002`, Income Tax Act + MSMED Sec 15)
- Applies **only** to `udyamClass === 'MICRO' || udyamClass === 'SMALL'` (exclude `MEDIUM`; emit `CHECK_UDYAM` if `UNKNOWN`).
- Start date: `acceptanceDate` (if missing, fall back to `invoiceDate` **and** emit `info` assumption note).
- Max credit days:
  - `hasWrittenAgreement === true` → `min(agreedDueDays ?? 45, 45)`
  - `hasWrittenAgreement === false` → `15`
- `sec43bhDueDate = addDays(startDate, maxDays)`.
- If `amountUnpaid > 0`:
  - `asOfDate > sec43bhDueDate` AND `sec43bhDueDate <= fyEnd(startDate)` (March 31) AND `asOfDate >= fyEnd(startDate)` → **`DISALLOWED_MAR31`** (error: expense disallowed in that FY; deductible only in FY paid; no ITR-filing grace period).
  - Else if `asOfDate > sec43bhDueDate` → **`OVERDUE`** (warning: risk of disallowance if unpaid past March 31).
  - Else if `diffDays(sec43bhDueDate, asOfDate) <= 10` → **`APPROACHING`** (warning).
- *Caveat badge:* Surface informational note regarding Udyam-registered traders (verify applicability with CA).

### 6.3 MSMED Sec 16 Compound Interest (`T11`)
- Statutory rate: `annualRateBps = 3 * rbiBankRateBps`.
  - Default as of `2026-12-31`: `rbiBankRateBps = 625` (`6.25%`) → `annualRateBps = 1875` (`18.75%` p.a.). **User-editable.**
- Appointed day: day after `dueDate` (`addDays(acceptanceDate, maxDays) + 1`).
- Compounding with **monthly rests**:
  - Iterate month-by-month from `appointedDay` to `endDate` (payment/as-of date).
  - For each full calendar-month rest: `interest = roundHalfUp(runningPrincipal * (annualRateBps / 10000) / 12)`.
  - For partial first/last month: pro-rate by `daysInPeriod / daysInThatMonth` (transparently displayed in the schedule table so a CA can verify every single rupee!).
  - `runningPrincipal += interest`.
- Output month-by-month ledger: `{ periodStart, periodEnd, days, openingPaisa, interestPaisa, closingPaisa }`.
- Note on tax: Sec 16 interest is **not deductible** as a business expense (Sec 23 MSMED Act).

---

## 7. Security Rule for All Exports (`TKT-SEC-001`)
Before writing ANY untrusted string cell to CSV or XLSX:
- If trimmed or raw string begins with `=`, `+`, `-`, `@`, `\t`, or `\r` → prefix with single quote `'` (for CSV) and write as explicit **string cell type** (`t: 's'`) in XLSX (so Excel/LibreOffice never executes formulas!).

---

## 8. Zero-API Gap Closure Rules (`TKT-TCS-*`, `TKT-BOS-*`, `TKT-RCM-*`, `TKT-IMS-004..006`, `TKT-BNK-*`)

| Rule ID | Severity | Condition | Citation / Note |
| :--- | :---: | :--- | :--- |
| `TKT-TCS-001` | `warning` | `fyStartYear >= 2025` and mapped `tcsAmount > 0` | Finance Act 2025 — Sec 206C(1H) omitted w.e.f. `2025-04-01`. Verify surviving category (`206C(1)`, `206C(1F)`, `206C(1G)`). |
| `TKT-TCS-002` | `info` | `fyStartYear <= 2024` and `tcsAmount > 0` ≠ `0.1%` estimate | Historical Sec 206C(1H) check (FY 2020–21 to FY 2024–25). |
| `TKT-TCS-003` | `warning` | `ecommerceTcsMode === true` and `tcsAmount` ≠ `0.5%` (≥ `2024-07-10`) or `1.0%` (< `2024-07-10`) | Notification 15/2024-CT & 01/2024-IT (GST Sec 52). |
| `TKT-BOS-001` | `error` | `docType === 'BOS'` and `totalTax > 0` | CGST Act Sec 31(3)(c) — Bill of Supply cannot charge GST. |
| `TKT-BOS-002` | `warning` | `docType === 'INV'`, `taxableValue > 0`, `totalTax === 0`, not Export, not RCM | Verify exempt (`BOS`), LUT export, or RCM. |
| `TKT-RCM-001` | `warning` | `reverseCharge === true` and `totalTax > 0` in invoice total | CGST Sec 9(3) — recipient pays RCM in cash ledger (`GSTR-3B Table 3.1(d)`). |
| `TKT-RCM-002` | `info` | `reverseCharge !== true`, `totalTax === 0`, SAC in RCM watch-list (`996511`, `998211`, `998212`, `998525` excluding PAN[3]=`C`, `997212`, `998397`) | Notification 13/2017-CT(R) as amended; calibrated prompt only. |
| `TKT-IMS-004` | `error` | Carried `CRN` Pending ≥ 1 period (or cross-client snapshot GSTIN mismatch) | GST IMS 1-period credit note pending limit. |
| `TKT-IMS-005` | `warning` | Carried `INV`/`DRN` still Pending from prior snapshot | GST IMS aging monitor. |
| `TKT-IMS-006` | `info` | Prior-snapshot item absent from current portal export | Resolved/accepted/rejected/withdrawn since prior period. |
| `TKT-BNK-001` | `error` | Paid invoice has no non-reversed Deposit/Credit match in statement | `T12` local bank statement audit. |
| `TKT-BNK-002` | `error` | Matching credit has reversal/bounce keyword or equal debit within `[-1, +7]` days | `T12` reversal/bounce guard. |
| `TKT-BNK-003` | `warning` | Credit matches invoice net of statutory TDS (`0.1%`/`1%`/`2%`/`5%`/`10%` of taxable value) | Confirm TDS in Form 26AS / AIS. |
| `TKT-BNK-004` | `warning` | Ref-matched credit differs from invoice total | Check partial payment, short deduction, or gateway MDR fee. |
| `TKT-BNK-005` | `warning` | Same bank credit matched to ≥ 2 paid invoices | Duplicate allocation or batch settlement review. |
