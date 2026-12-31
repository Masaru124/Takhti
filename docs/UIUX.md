# UIUX.md — "Touchstone Ledger" Design System & UX Specification

> **Aesthetic Direction:** Warm, tactile, calm precision — inspired by an Indian goldsmith's black basalt touchstone paired with cream ledger paper and crisp red-ink margins. Zero flashy gradients, zero generic SaaS purple, zero banner ads, zero cluttered dashboards.
> **Last Updated:** 2026-12-31

---

## 1. Visual Design Tokens

### Color Palette (Light Mode Default — WCAG AA Verified Contrast Goals)

| Token | Hex | Usage |
| :--- | :---: | :--- |
| `--bg-paper` | `#FAF8F4` | Primary canvas — warm ledger cream (reduces glare for accountants working hours) |
| `--bg-surface` | `#FFFFFF` | Cards, tables, dropzones, modals |
| `--bg-sunk` | `#F1EDE5` | Table headers, code chips, subtle recessed wells |
| `--ink-primary` | `#14191F` | Basalt slate — body text, headings, primary buttons |
| `--ink-secondary` | `#4E5660` | Subtitles, column hints, citations |
| `--ink-muted` | `#6E7681` | Placeholders, footers, metadata |
| `--border-rule` | `#DED8CC` | Crisp hairline dividers (like ruled ledger paper) |
| `--accent-brass` | `#A67C1E` | Primary assay mark / active focus / matched highlights (decorative & high-contrast variant `#7E5C10` for text) |
| `--accent-vermilion` | `#B83A28` | Errors, `DISALLOWED_MAR31`, hard blockers (traditional *bahi* red ink) |
| `--status-ok` | `#1F6E4A` | Valid GSTIN, matched rows, offline-ready dot |
| `--status-warn` | `#9A5B0E` | Approaching 180d/43B(h), tolerant match, deemed-acceptance warning |
| `--status-info` | `#245B7A` | Informational notes, Sec 77 relief context |

*Dark mode (Basalt Mode — optional toggle):* Deep slate `#111519` canvas, `#181E24` cards, `#EDE8DF` ink, muted brass `#D4A942` accent.

### Typography (Self-Hosted `woff2` — Zero External CDN)
- **Display / Headings:** `Instrument Sans` or `Plus Jakarta Sans` (clean, legible numerals, self-hosted Latin subset — fallback: `system-ui`).
- **Body / UI:** System sans stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) for ultra-fast initial load.
- **Data / GSTIN / Money / Code:** `JetBrains Mono` (or system monospace) with **`font-variant-numeric: tabular-nums`** on EVERY rupee amount, date, GSTIN, invoice number, and delta column! Decimal points MUST align vertically.

### Brand Mark
- Simple 24×24 geometric SVG: rounded slate tablet (`#14191F`, evoking a traditional *takhti*) with a subtle brass/chalk ruled stroke (`#D4A942`). Works cleanly as favicon, header logo, and PWA icon.

---

## 2. Core UX Laws (Why People Will Actually Come Back)

1. **Instant value in < 3 seconds:** Every file tool displays a prominent **"Try with sample file"** button right inside the dropzone. Nobody has to hunt for a spreadsheet just to see how Takhti works.
2. **One predictable 3-step rhythm across all file tools:**
   - **Step 1: Drop files** (drag-drop or click; shows file size + row count immediately; never leaves device).
   - **Step 2: Confirm columns** (auto-detected header row & column mapping; warns clearly on ambiguous `DD/MM` dates; optional *"Save mapping on this device"*).
   - **Step 3: Review & export** (summary KPI bar → filter chips → virtualized table with expandable plain-English findings → one-click safe XLSX/CSV/PDF export).
3. **Calm, factual error writing (zero scare tactics):**
   - ❌ *"DANGER! You are facing a ₹25,000 GST notice!!"*
   - ✅ *"IGST charged on intra-state supply (27 → 27). Fix tax head to CGST + SGST before sending. If already paid under the wrong head, Sec 77 CGST allows interest-free correction & 2-year refund."*
4. **Trust made visible, not shouted:**
   - Sticky top-bar pill: `● 0 uploads · Offline ready` (turns live green once Service Worker activates; clicking opens a crisp 3-line *"How to verify: turn off Wi-Fi or check DevTools Network tab"* popover).
   - Tool header chip: `Rules: FY 2026–27 (2026-12-31)`.
   - Never hide disclaimers in tiny legalese — one clean hairline footer strip on every tool & exported report.
5. **Keyboard-first for CAs & power users:**
   - `Cmd/Ctrl + K`: Command palette (search all 11 tools, jump to recent, load sample).
   - Arrow keys + `Enter` inside review tables; `/` focuses table search; `Esc` closes drawers.

---

## 3. Page Layouts (Wireframe Structure)

### A. Hub Home (`/`)
```text
┌───────────────────────────────────────────────────────────────────┐
│ [◆] Takhti   "Local touchstone for GST paperwork"   [⌘K] [● Local] │
├───────────────────────────────────────────────────────────────────┤
│  Search tools (GSTIN, 2B, IMS, HSN, 43B(h), PDF...)               │
│  [All]  [Pre-Flight]  [Reconcile & Aging]  [Paperwork]            │
│                                                                   │
│  PRE-FLIGHT                                                       │
│  ┌────────────────┐ ┌────────────────┐ ┌────────────────┐         │
│  │ GSTIN Inspector│ │ Sales Linter   │ │ GST Calculator │ ...     │
│  │ Batch Mod-36   │ │ Rule 46 & PoS  │ │ Exact paisa    │         │
│  └────────────────┘ └────────────────┘ └────────────────┘         │
│                                                                   │
│  RECONCILE & AGING                                                │
│  ┌─────────────────────────────┐ ┌─────────────────────────┐      │
│  │ Purchase ↔ GSTR-2B / IMS    │ │ 180d ITC & Sec 43B(h)   │ ...  │
│  │ Diff & Action Sheet         │ │ Aging Watchlist         │      │
│  └─────────────────────────────┘ └─────────────────────────┘      │
│                                                                   │
│  PAPERWORK                                                        │
│  [Excel→PDF Pack]  [PDF Toolkit]  [CSV Normalizer]  [MSMED Calc]  │
├───────────────────────────────────────────────────────────────────┤
│  Zero uploads · MIT Open Source · Rules: 2026-12-31 · GitHub      │
└───────────────────────────────────────────────────────────────────┘
```

### B. Tool Workspace — Reconciliation Example (T05)
```text
┌───────────────────────────────────────────────────────────────────┐
│ ← Hub   Purchase ↔ GSTR-2B / IMS Diff      [Rules: 2026-12-31]    │
├───────────────────────────────────────────────────────────────────┤
│ [1. Upload] ────── [2. Map Columns] ────── [3. Review & Export]   │
│                                                                   │
│  Summary KPI Strip (tabular-nums)                                 │
│  [Matched: 412] [Minor Tol: 14] [Mismatch: 9] [Missing Books: 6]  │
│  [Missing Portal: 3] [Duplicates: 2]   |  ITC Diff: ₹18,420.00    │
│                                                                   │
│  Filters: [All] [Action Needed] [Tax Head] [Deemed Accept Risk]   │
│  Tolerance: [₹1] [₹5] [₹10]   Date window: [±3d]   [Export XLSX]  │
│  ┌──────────────────────────────────────────────────────────────┐ │
│  │ Bucket     │ Supplier │ Inv #     │ Books ₹  │ Portal ₹ │ IMS│ │
│  │ TAX HEAD   │ 27AAA..  │ INV/0042  │ 11,800   │ 11,800   │ R/P│ │
│  │  ↳ Expanded: Books CGST+SGST ₹1,800 vs Portal IGST ₹1,800    │ │
│  │              Rule TKT-REC-003 · Verify PoS before accepting. │ │
│  └──────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────┘
```

---

## 4. Accessibility & Responsive Behavior

- **WCAG 2.1 AA:** Minimum `4.5:1` contrast for all text (use `--ink-secondary` `#4E5660`, never faint gray); never convey severity by color alone (always pair color + icon + text badge: `Error`, `Warning`, `Info`).
- **Focus management:** Visible `2px` brass/slate focus ring (`:focus-visible`) on every control; modal/drawer traps focus and restores on `Esc`.
- **Responsive layout:**
  - **Desktop (≥1024px):** Primary workbench (full multi-column tables, side-by-side upload slots).
  - **Tablet (768–1023px):** Stacked upload slots, horizontal scroll with pinned first column (`Invoice #`).
  - **Mobile (<768px):** Fully usable hub, T01 (paste GSTINs), T03 (HSN lookup), T04 (calculator), and T11 (MSMED interest); large file diff tables collapse gracefully to summary cards + horizontal scroll + export.
- **Motion:** Respect `prefers-reduced-motion`. Subtle crisp transitions only (`120–160ms`).

---

## 5. Microcopy & Empty-State Standards

- **Privacy popover:** *"Takhti has no backend server. Your files stay in this browser tab's memory and disappear when you close it. Verify anytime: disconnect Wi-Fi and run a file."*
- **Live GSTIN link:** *"Valid checksum ≠ active registration. Check live status on gst.gov.in ↗"* (opens in new tab with `rel="noopener noreferrer"`).
- **Clear-data button:** *"Erase saved column mappings & settings from this browser."*
- **No-data dropzone:** Name exact accepted formats (`.xlsx, .xls, .csv` or `.json`), max size (`25 MB`), and include one-click sample trigger.
