# Takhti

**Zero-upload, browser-local, open-source suite of 12 deterministic Indian GST, invoice, bank-audit & MSME paperwork utilities.**

> Drop your existing Tally, Zoho, Excel, or GST portal files → get deterministic checks, reconciliations, PDFs, and action sheets in seconds. **0 bytes leave your device.**

- **Zero backend, zero login, zero ads, zero analytics.**
- **Verifiable privacy:** Strict per-route SHA-256 `Content-Security-Policy` (`connect-src 'self'`, no `'unsafe-inline'` in `script-src`) + offline Service Worker. Disconnect Wi-Fi and run every tool.
- **Deterministic tax logic only:** Every warning/error carries a `TKT-*` Rule ID, plain-English fix, and statutory citation (FY 2026–27 snapshot, incl. Sec 74A, Sec 77/19, Sec 43B(h), Rule 46, IMS rules, Mod-36, RBI Bank Rate 6.25% editable).
- **Safe supply chain:** Banned frozen `xlsx@0.18.x` from npm; vendors SheetJS `0.20.3` with SHA-512 verification; neutralizes CSV/XLSX formula injection (`TKT-SEC-001`); sanitizes ZIP filenames against path traversal; performs true raster-flattened PDF redaction.

---

## Included Tools (All 11 Live)

| Cluster | ID | Tool |
| :--- | :-: | :--- |
| Pre-Flight | **T01** | **Batch GSTIN Inspector** — Mod-36 checksum, state codes (`26`, `38`, `97`, `99`; rejects discontinued `25`), PAN entity decode, duplicates, live `gst.gov.in` links |
| Pre-Flight | **T02** | **Sales Register Pre-Flight Linter** — Rule 46 serials/gaps/supporting fields, PoS vs tax head (Sec 77/19 note), HSN digit length, arithmetic checks, FY-aware Sec 74A / 73-74 |
| Pre-Flight | **T03** | **Offline HSN / SAC Lookup** — **22,470** real MIT-licensed CBIC-derived codes (21,789 HSN + 681 SAC, rates intentionally omitted — links to `cbic-gst.gov.in`) + local CSV/XLSX override |
| Pre-Flight | **T04** | **GST Split & Multi-Line Calculator** — Integer-paisa inclusive/exclusive, discount, cess, CGST+SGST vs IGST, Indian rupee words |
| Reconcile | **T05** | **Purchase Register ↔ GSTR-2B / IMS Diff** — 3-pass normalized matcher, tax-head mismatch, duplicates, IMS deemed-acceptance & CN pending restriction checks, action sheet export |
| Reconcile | **T06** | **180-Day ITC & Sec 43B(h) Aging Checker** — Rule 37 180-day clock, 15/45-day MSME March 31 disallowance, ₹ at risk summary |
| Reconcile | **T07** | **GSTR-1 / GSTR-3B JSON Viewer** — Flattens portal JSON into readable tables, summed totals & Excel/CSV export |
| Paperwork | **T08** | **Excel/CSV → Batch GST Invoice PDF Pack** — Local A4 PDFs + optional UPI QR (`qrcode`) + `fflate` ZIP + sanitized filenames + `wa.me` share links |
| Paperwork | **T09** | **Invoice PDF Toolkit** — Watermark, merge, rotate, and **true destructive raster redaction** (strips underlying selectable text) |
| Paperwork | **T10** | **Tally / Zoho / Excel Column Normalizer** — Auto-detects header row, trims whitespace, normalizes Indian dates & comma numbers, dedupes |
| Paperwork | **T11** | **MSMED Sec 16 Interest & Reminder** — Monthly-rest compounding at 3× editable RBI Bank Rate (`6.25%` → `18.75%` p.a.) + EN/HI reminders |
| Reconcile | **T12** | **Bank Statement ↔ Paid Invoice Audit** — HDFC/ICICI/SBI/Axis CSV/XLSX vs paid invoices; flags ghost-paid bills, bounces/reversals & TDS-adjusted matches |

*Core Takhti is strictly zero-upload and local-first — features like WhatsApp bots, OCR, Account Aggregator, live IRN minting, and bundled GST rates are permanently out of scope; see [docs/NON_GOALS.md](docs/NON_GOALS.md).*

---

## Development & Verification

```bash
npm install
npm run check:deps                        # Blocks vulnerable npm xlsx@0.18.x
npm --workspace=@takhti/core run build    # Pure zero-DOM TS engine
npm --workspace=@takhti/core run test     # Vitest rules, edge cases & 10k-row perf bench
npm --workspace=@takhti/web run build     # Next.js static export + SHA-256 CSP + offline sw.js
npm run typecheck
python3 apps/web/e2e/verify_all.py        # Headless Chromium E2E across all 11 tools, CSP & offline mode
```

## Verify Privacy Offline Yourself

1. Open the app once and wait for the green **`0 uploads · Offline ready`** pill in the header.
2. Turn off Wi-Fi or set DevTools → Network → **Offline**.
3. Reload and run any tool — confirm **0 outbound requests** and identical results.

## Documentation

See [docs/README.md](docs/README.md), [AGENTS.md](AGENTS.md), and [CONTEXT.md](CONTEXT.md).

## Disclaimer

Takhti performs **deterministic mechanical checks only**. It cannot verify live active/cancelled GSTIN registration on GSTN and is **not** legal, tax, or CA advice. Always confirm live status on `services.gst.gov.in` and review edge cases with your Chartered Accountant.

## License

[MIT](LICENSE)
