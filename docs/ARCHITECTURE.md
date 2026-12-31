# ARCHITECTURE.md — System Architecture & Data Model

> **Architectural Invariant:** Zero backend, zero network calls for user data, pure zero-DOM core package, Web Worker isolation for all file parsing and heavy computation.
> **Last Updated:** 2026-12-31

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Device["User's Browser (100% Local RAM — 0 Bytes Uploaded)"]
        UI["apps/web Shell (React 19 + Router + PWA SW)"]
        LS[("localStorage (Column Mappings & Optional Seller Profile ONLY)")]
        File["Local File Input (XLSX / CSV / JSON / PDF)"]

        subgraph Workers["Dedicated Web Workers (Off Main Thread)"]
            PW["parse.worker.ts (SheetJS 0.20.3 / PapaParse / Zod)"]
            RW["compute.worker.ts (@takhti/core Validators, Matcher, Aging)"]
            PDFW["pdf.worker.ts (pdf-lib / pdfjs-dist / fflate)"]
        end

        Core["@takhti/core (Pure TS, Zero-DOM, Integer Paisa)"]
        Out["Safe Export (CSV / XLSX Neutralized, PDF, ZIP, wa.me Links)"]
    end

    CF["Cloudflare Pages (Static Assets + _headers CSP: connect-src 'self')"]

    CF -. "First load only (cached offline by SW)" .-> UI
    File --> PW
    UI <--> LS
    UI -- "Transferable ArrayBuffer / progress events" --> PW
    PW -- "Normalized Canonical Rows" --> RW
    RW --> Core
    RW -- "Findings / DiffBuckets / AgingRows" --> UI
    UI --> PDFW
    UI --> Out
    RW --> Out
```

### Runtime Principles
1. **Strict isolation of parsing & compute:** Every file read (`File.arrayBuffer()`) is transferred to a Web Worker so 10k–100k row files never freeze scrolling, clicks, or animations.
2. **One canonical domain model:** Whether a file came from Tally, Zoho Books, Vyapar, Excel, GSTR-2B JSON, or IMS Excel, it is normalized into `@takhti/core`'s canonical types *once* before hitting any validator or matcher.
3. **Ephemeral invoice data by default:** Invoice rows, GSTIN lists, and PDFs live **only in JS RAM** and vanish on tab close/reload. `localStorage` stores **only** user-opted preferences: saved column-header mappings, last-used turnover tier, UI theme, and (only if explicitly ticked) seller letterhead for Tool #8 with a one-click **"Clear All Local Data"** control.
4. **Progressive lazy loading:** Hub shell loads first (≤120 kB gz). Heavy libraries (SheetJS, `pdf-lib`, `pdfjs-dist`, HSN dataset) load dynamically only when the user opens a tool that requires them.

---

## 2. Monorepo Directory Layout

```text
takhti/
├── package.json                  # pnpm workspace root scripts
├── pnpm-workspace.yaml
├── biome.json                    # Unified lint + format config
├── tsconfig.base.json            # strict + noUncheckedIndexedAccess
├── AGENTS.md
├── CONTEXT.md
├── docs/
├── packages/
│   └── core/                     # @takhti/core — MIT, zero-DOM, reusable in Node/Browser/CLI
│       ├── package.json
│       ├── src/
│       │   ├── index.ts          # Public barrel exports
│       │   ├── types.ts          # Canonical data model (Section 3 below)
│       │   ├── money.ts          # Integer paisa parsing, half-up rounding, INR words
│       │   ├── constants/
│       │   │   ├── meta.ts       # RULE_SNAPSHOT_DATE, DEFAULT_RBI_BANK_RATE_BPS
│       │   │   ├── states.ts     # All official GST state/UT codes (incl. 26, 38, 97, 99)
│       │   │   ├── rules.ts      # Registry of TKT-* rule IDs, titles, citations, severities
│       │   │   └── NOTICE.md     # Reference data provenance
│       │   ├── validators/
│       │   │   ├── gstin.ts      # Mod-36 checksum, shape, state, PAN entity type
│       │   │   ├── sales.ts      # Rule 46, serial, PoS vs tax head, HSN length, tax math
│       │   │   └── ims.ts        # IMS credit-note pending restriction checks
│       │   ├── parsers/
│       │   │   ├── dates.ts      # DD-MM-YYYY, DD/MM/YY, ISO, Excel serial date parser
│       │   │   ├── numbers.ts    # Indian comma format (1,25,000.50), Cr/Dr sign handling
│       │   │   ├── headers.ts    # Header-row offset detector + fuzzy column auto-mapper
│       │   │   ├── gstr2b.ts     # Zod-validated GSTR-2B JSON → CanonicalTaxDoc[]
│       │   │   ├── ims.ts        # IMS Excel/JSON/CSV → CanonicalTaxDoc[]
│       │   │   └── presets.ts    # Built-in mapping hints (Tally, Zoho, Generic GST)
│       │   ├── reconcile/
│       │   │   ├── normalize.ts  # Invoice number canonicalizer (INV/26-27/0042 → 42)
│       │   │   ├── matcher.ts    # Multi-pass exact → normalized → tolerant matcher
│       │   │   └── summary.ts    # Bucket totals & tax-head delta aggregations
│       │   ├── aging/
│       │   │   ├── itc180.ts     # 180-day unpaid ITC reversal clock
│       │   │   ├── sec43bh.ts    # 15/45-day MSME disallowance & March 31 cutoff
│       │   │   └── msmed16.ts    # Monthly-rest 3× RBI Bank Rate compounding schedule
│       │   └── export/
│       │       ├── csvSafe.ts    # Formula-injection neutralizer
│       │       └── reports.ts    # Action sheet & error report tabular builders
│       └── tests/
│           ├── fixtures/         # Anonymized real-world messy CSV/XLSX/JSON files
│           └── *.test.ts         # Deterministic unit + property + regression tests
└── apps/
    └── web/                      # @takhti/web — Static Vite + React 19 + TS PWA
        ├── public/
        │   ├── _headers          # Cloudflare Pages CSP & security headers
        │   ├── _redirects        # SPA fallback (/* /index.html 200)
        │   ├── fonts/            # Self-hosted woff2 subsets (zero Google Fonts CDN)
        │   └── icons/            # PWA icons + basalt/brass Takhti mark
        ├── src/
        │   ├── main.tsx
        │   ├── app/              # Router, Layout, Theme, SW status hook
        │   ├── shell/            # Hub grid, search, Cmd+K palette, privacy/rule badges
        │   ├── components/       # FileDropzone, ColumnMapper, DataTable, RulePill, Toast
        │   ├── workers/          # parse.worker.ts, compute.worker.ts, pdf.worker.ts
        │   ├── samples/          # Small built-in anonymized demo datasets
        │   └── tools/            # One self-contained directory per tool (t01..t11)
        └── e2e/                  # Playwright: offline test, zero-outbound-bytes, CSP headers
```

---

## 3. Canonical Data Model (`packages/core/src/types.ts`)

All amounts are **integer paisa** (`type Paisa = number`, where `100` paisa = `₹1.00`). All dates are **ISO calendar strings** (`type IsoDate = string`, format `YYYY-MM-DD`, timezone-free to avoid UTC-offset day-shift bugs!).

```ts
/** Integer paisa (100 = ₹1.00). Never use raw float rupees for arithmetic. */
export type Paisa = number;

/** Calendar date string in YYYY-MM-DD format (no timezone drift). */
export type IsoDate = string;

/** Basis points (e.g., 18% = 1800, 6.25% = 625). */
export type Bps = number;

export type Severity = 'error' | 'warning' | 'info';

export type DocType = 'INV' | 'CRN' | 'DRN' | 'BOS'; // Tax Invoice, Credit Note, Debit Note, Bill of Supply

export type SupplyType = 'B2B' | 'B2C' | 'EXPORT' | 'SEZ' | 'DEEMED_EXPORT' | 'UNKNOWN';

export type ImsAction = 'A' | 'R' | 'P' | 'NONE'; // Accept, Reject, Pending, No Action

export type UdyamClass = 'MICRO' | 'SMALL' | 'MEDIUM' | 'UNKNOWN';

export interface TaxBreakdown {
  taxableValue: Paisa;
  igst: Paisa;
  cgst: Paisa;
  sgst: Paisa;       // Includes UTGST
  cess: Paisa;
  totalTax: Paisa;   // igst + cgst + sgst + cess
  invoiceValue: Paisa;
}

/** Single citation-backed lint/reconciliation finding. */
export interface Finding {
  ruleId: string;           // e.g. "TKT-GSTIN-004", "TKT-POS-001"
  severity: Severity;
  rowIndex: number;         // 0-based index in source table (-1 for document-level)
  sourceRowNumber?: number; // 1-based Excel/CSV row for user reference
  field?: string;           // Column or JSON key triggering the finding
  message: string;          // Plain-English explanation
  suggestion?: string;      // Actionable fix
  citation?: string;        // e.g. "CGST Rule 46(b)" or "Sec 77 CGST Act"
  value?: string;           // Offending sanitized value snippet
}

/** Result of offline GSTIN inspection (T01). */
export interface GstinInspection {
  raw: string;
  normalized: string;
  isValidFormat: boolean;
  isValidChecksum: boolean;
  stateCode: string | null;
  stateName: string | null;
  pan: string | null;
  entityTypeCode: string | null;
  entityTypeLabel: string | null;
  entityNumberChar: string | null;
  defaultChar: string | null;
  expectedChecksum: string | null;
  actualChecksum: string | null;
  isDuplicate: boolean;
  findings: Finding[];
}

/** Canonical sales invoice row (T02 / T08). */
export interface SalesInvoiceRecord {
  rowIndex: number;
  sourceRowNumber: number;
  invoiceNumber: string;
  invoiceDate: IsoDate | null;
  docType: DocType;
  supplyType: SupplyType;
  supplierGstin: string | null;
  supplierStateCode: string | null;
  recipientGstin: string | null;
  recipientName: string | null;
  recipientAddress: string | null;
  placeOfSupplyStateCode: string | null;
  reverseCharge: boolean | null;
  hsnOrSac: string | null;
  description: string | null;
  quantity: number | null;
  uqc: string | null;
  rateBps: Bps | null;
  amounts: TaxBreakdown;
  irnPresent: boolean | null;
}

/** Canonical inward/purchase document used by GSTR-2B, IMS & Purchase Register (T05). */
export interface CanonicalInwardDoc {
  id: string;                  // Stable in-memory UUID/index key
  source: 'BOOKS' | 'GSTR2B' | 'IMS';
  sourceRowNumber?: number;
  supplierGstin: string;       // Uppercase trimmed
  supplierName: string | null;
  docType: DocType;
  docNumber: string;           // Raw number
  normalizedDocNumber: string; // Produced by normalizeInvoiceNumber()
  docDate: IsoDate | null;
  reverseCharge: boolean;
  itcAvailable: 'Y' | 'N' | 'UNKNOWN';
  itcReason?: string;
  amounts: TaxBreakdown;
  // IMS / Portal metadata (optional for BOOKS)
  filingPeriod?: string;       // MMYYYY or YYYY-MM
  supplierFilingDate?: IsoDate | null;
  originalDocNumber?: string;  // For CRN/DRN/amendments
  isAmendment?: boolean;
  currentImsAction?: ImsAction;
  priorOriginalRejected?: boolean;
}

export type ReconcileBucket =
  | 'MATCHED'
  | 'MATCHED_TOLERANCE'
  | 'VALUE_MISMATCH'
  | 'TAX_HEAD_MISMATCH'
  | 'MISSING_IN_BOOKS'
  | 'MISSING_IN_PORTAL'
  | 'AMBIGUOUS_OR_DUPLICATE';

export interface ReconcileMatchPair {
  bucket: ReconcileBucket;
  matchPass: 'EXACT' | 'NORMALIZED_KEY' | 'TOLERANT_VALUE_DATE' | 'NONE';
  booksDoc: CanonicalInwardDoc | null;
  portalDoc: CanonicalInwardDoc | null;
  deltas: {
    taxableValue: Paisa;
    igst: Paisa;
    cgst: Paisa;
    sgst: Paisa;
    cess: Paisa;
    totalTax: Paisa;
    invoiceValue: Paisa;
  } | null;
  suggestedImsAction: ImsAction | null;
  imsNotes: string[];
  findings: Finding[];
}

export interface ReconcileConfig {
  amountTolerancePaisa: Paisa;   // Default: 100 (₹1.00); presets ₹0 / ₹1 / ₹5 / ₹10
  dateToleranceDays: number;     // Default: 3
  ignoreLeadingZeros: boolean;   // Default: true
  stripFinancialYearPrefix: boolean; // Default: true
}

/** Payables aging row (T06). */
export interface PayableRecord {
  rowIndex: number;
  sourceRowNumber: number;
  supplierName: string;
  supplierGstin: string | null;
  invoiceNumber: string;
  invoiceDate: IsoDate | null;
  acceptanceDate: IsoDate | null; // Falls back to invoiceDate if absent (flagged as assumption)
  agreedDueDays: number | null;
  hasWrittenAgreement: boolean;
  paidDate: IsoDate | null;
  amountUnpaid: Paisa;
  itcClaimed: Paisa;
  udyamClass: UdyamClass;
}

export interface AgingResult {
  record: PayableRecord;
  daysSinceInvoice: number | null;
  daysSinceAcceptance: number | null;
  itc180Status: 'OK' | 'APPROACHING' | 'OVERDUE_REVERSAL_DUE' | 'PAID' | 'UNKNOWN';
  itc180DueDate: IsoDate | null;
  sec43bhStatus: 'NOT_APPLICABLE' | 'OK' | 'APPROACHING' | 'OVERDUE' | 'DISALLOWED_MAR31' | 'PAID' | 'CHECK_UDYAM';
  sec43bhDueDate: IsoDate | null;
  findings: Finding[];
}

/** Saved column mapping preset (safe for localStorage — header names ONLY). */
export interface ColumnMappingPreset {
  id: string;
  toolId: 'T01' | 'T02' | 'T05' | 'T06' | 'T10';
  label: string;              // e.g. "Tally Sales Register v2"
  headerRowIndex: number;     // 0-based row where headers live
  mapping: Record<string, string>; // canonicalFieldKey -> sourceHeaderName
  updatedAt: IsoDate;
}

/** Safe Worker messaging envelope. */
export type WorkerRequest<TType extends string, TPayload> = {
  requestId: string;
  type: TType;
  payload: TPayload;
};

export type WorkerResponse<TData> =
  | { requestId: string; status: 'progress'; percent: number; stage: string }
  | { requestId: string; status: 'ok'; data: TData; durationMs: number }
  | { requestId: string; status: 'error'; code: string; message: string };
```

---

## 4. `localStorage` Schema (Strict Privacy Boundary)

| Key | Contents | Stores User Financial Data? |
| :--- | :--- | :---: |
| `takhti:v1:prefs` | `{ theme, recentTools[], defaultTurnoverTier }` | **No** |
| `takhti:v1:mappings` | `ColumnMappingPreset[]` (header labels only) | **No** |
| `takhti:v1:sellerProfile` | Optional T08 invoice letterhead (`name`, `gstin`, `address`, `upiId`) — **only saved if user ticks "Remember on this device"** | Opt-in only |

Provide a prominent **"Clear local data"** button inside Settings / Privacy drawer that calls `localStorage.clear()` and clears CacheStorage on request.

---

## 5. Worker Boundaries & Error Handling

1. **Pre-parse guards:** Reject files > `25 MB` before transferring buffer; abort table ingestion > `100,000` rows with a clear message suggesting splitting by month/quarter.
2. **Typed failure codes:** `FILE_TOO_LARGE`, `ROW_LIMIT_EXCEEDED`, `UNSUPPORTED_FORMAT`, `INVALID_JSON_SCHEMA`, `PASSWORD_PROTECTED_PDF`, `MISSING_REQUIRED_COLUMNS`, `WORKER_CRASHED`.
3. **Zero silent drops:** If a row fails date or number parsing, **never skip it silently** — emit a canonical record with `null` field + an explicit `Finding` citing `sourceRowNumber`.
4. **Cancellation:** Every long-running Worker task supports Abort/Terminate + recreate so a user dropping the wrong 20 MB file isn't trapped.

---

## 6. Deployment & Static Headers (`apps/web/public/_headers`)

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
```

> **Note on `connect-src 'self'`:** Allows the Service Worker to precache same-origin static assets while **hard-blocking** any outbound XHR/fetch to third-party domains. Verify at Phase 1 build time that Vite/Workbox/pdfjs require no extra directives (keep it as tight as possible — never add wildcard hosts).
