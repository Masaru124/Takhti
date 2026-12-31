# TESTING.md — Verification & Testing Strategy

> **Invariant:** No tax calculation, reconciliation matcher, or security control ships without executable tests proving both happy paths **and** ugly real-world edge cases.
> **Last Updated:** 2026-12-31

---

## 1. Test Pyramid

| Layer | Tool | Focus | CI Gate |
| :--- | :--- | :--- | :---: |
| **1. Core Unit & Rule Tests** | `vitest` (`packages/core`) | Every `TKT-*` rule, Mod-36 checksum, paisa rounding, Indian dates, invoice normalization, Sec 74A/77/43B(h)/Sec 16 math, CSV formula neutralization. | **Required** |
| **2. Real-World Fixture Regression** | `vitest` (`packages/core/tests/fixtures/`) | Anonymized exports mirroring Tally, Zoho Books, messy Excel, GSTR-2B JSON, and IMS Excel/JSON (merged header rows, trailing spaces, mixed separators, credit notes, multi-rate lines). | **Required** |
| **3. Property / Fuzz Checks** | `vitest` (deterministic seeded tests / `fast-check`) | `parseRupeesToPaisa` round-trips cleanly; `normalizeInvoiceNumber` is idempotent (`norm(norm(x)) === norm(x)`); matcher never drops a doc silently (`sum(buckets) === totalInputDocs`). | **Required** |
| **4. Performance Benchmarks** | `vitest` bench / Node timing script | 10,000-row sales lint + 10,000-row GSTR-2B diff finish well inside `< 2.5 s`. | **Phase 2+** |
| **5. E2E, Offline & Privacy Tests** | `@playwright/test` (`apps/web/e2e/`) | Upload sample file → verify UI output → **assert 0 outbound non-same-origin requests** → go `context.setOffline(true)` → reload & verify tools still execute → verify CSP header blocks external fetch → verify Tool #9 redacted PDF yields empty text under redacted coords. | **Required** |
| **6. Typecheck, Lint & Bundle Budget** | `tsc --noEmit`, `biome check`, `vite build` | Strict TS clean, zero lint issues, initial Hub JS ≤ 120 kB gz, banned `xlsx@0.18.5` absent. | **Required** |

---

## 2. Critical Edge Cases That *Must* Have Tests

### Parsing & Money
- `parseRupeesToPaisa("1,25,000.50")` → `12500050`
- `parseRupeesToPaisa("₹ 100.005")` → half-up `10001` + precision note
- `parseRupeesToPaisa("(500.00)")` → `-50000`
- Odd-paisa CGST/SGST split (e.g., 18% of ₹100.05) — verify rounding delta never falsely fails `TKT-POS-003`
- Excel serial date `45658` (and pre-March-1900 boundary) vs `29-02-2025` (invalid non-leap!) vs `29-02-2024` (valid leap!)
- Messy Tally exports: 4–7 title rows before real headers, trailing spaces, mixed `DD.MM.YYYY` & `DD-MM-YY`, merged blank supplier cells

### GSTIN & Sales Register (T01, T02)
- Known valid Mod-36 GSTINs (e.g., `27AAPFU0939F1ZV`) + single-digit flip in every position (1–15) → MUST fail `TKT-GSTIN-004` (or `001`/`002`)
- Discontinued state code `25` → MUST error; merged `26`, `38` (Ladakh), `97`, `99` → MUST pass state check
- Multi-line invoice (3 line items sharing one `INV-101`) in line-item mode → MUST NOT trigger duplicate `TKT-INV-003`
- Turnover `≤₹5 Cr` B2B with 2-digit HSN → error; B2C with blank HSN → OK; Export with 6-digit HSN → error (needs 8!)
- Unregistered B2C invoice `₹50,000` missing address → warning (`TKT-INV-006`)
- FY 2023–24 vs FY 2024–25+ explanatory text selects Sec 73/74 vs **Sec 74A** correctly

### Reconciliation & IMS (T05)
- `INV/26-27/0042` (Books) vs `0042` (Portal) vs `INV-42` (Portal) — normalizer matches cleanly **without** stripping literal `2627` invoice numbers!
- Same invoice number under *two different supplier GSTINs* → MUST NEVER cross-match!
- `INV` and `CRN` with identical number under same supplier → MUST NEVER cross-match!
- Duplicate invoice in Books → MUST land in `AMBIGUOUS_OR_DUPLICATE`, never silently match one and hide the other
- Conservation invariant: `matched + tolerance + valueMismatch + taxHeadMismatch + missingInBooks + missingInPortal + ambiguous === inputTotal`
- IMS credit note pending restriction (`TKT-IMS-002`): already-rejected original CN / upward CN amendment / downward amendment of rejected original CN → MUST block `P` suggestion!

### Aging & Interest (T06, T11)
- 179 days unpaid → `APPROACHING`; 180 days unpaid → `OVERDUE_REVERSAL_DUE`; paid day 175 → `PAID`
- Sec 43B(h): Micro/Small unpaid >45 days (with agreement) past March 31 → `DISALLOWED_MAR31`; Medium supplier → `NOT_APPLICABLE`; Unknown Udyam → `CHECK_UDYAM`
- Sec 16: `6.25%` RBI Bank Rate → `18.75%` p.a. compounded monthly rests; verify against hand-computed reference schedule

### Security (T08, T09, Exports)
- Supplier name `=SUM(A1:A2)` / `+cmd|' /C calc'!A0` / `@foo` / `-1+1` → neutralized in CSV **and** typed as `'s'` in XLSX
- Filename `../../evil/bill?.pdf` → sanitized safe filename inside ZIP
- Tool #9 redacted PDF → parsed back by `pdfjs-dist` → verify sensitive marker string is **completely absent** from extracted text stream

---

## 3. Fixture Hygiene Rules
- **NEVER commit real people's names, real GSTINs, real PANs, phone numbers, or bank accounts** into `packages/core/tests/fixtures/`.
- Replace every real GSTIN with a **synthetically generated Mod-36-valid dummy GSTIN** (e.g., matching state code + dummy PAN `AAAAA0000A` + valid computed checksum).
- Include a short `fixtures/README.md` documenting which software/portal version each anonymized fixture shape came from (e.g., `tally-prime-4-purchase-register.anonymized.xlsx`).
