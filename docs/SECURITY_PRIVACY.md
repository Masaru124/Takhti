# SECURITY_PRIVACY.md — Threat Model, Privacy & Defense Controls

> **Core Security Guarantee:** Even if someone uploads a malicious spreadsheet or inspects network traffic in DevTools, Takhti must (1) transmit **0 bytes** of user data off-device, (2) never execute untrusted code/formulas, and (3) never leave fake "redacted" text extractable in exported PDFs.
> **Last Updated:** 2026-12-31

---

## 1. Threat Model

| # | Threat | Attack / Failure Vector | Mitigation |
| :-: | :--- | :--- | :--- |
| **T1** | **Silent data exfiltration** | Compromised dependency, analytics snippet, font CDN, or accidental `fetch()` sends invoice/GSTIN data off-device. | Strict CSP `connect-src 'self'`; zero analytics/telemetry; self-hosted fonts; automated Playwright test asserting `0` outbound non-same-origin requests during file processing. |
| **T2** | **Malicious XLSX / ZIP bomb** | Crafted `.xlsx` (actually a zip archive) expands to gigabytes and crashes browser RAM. | Hard `25 MB` raw file cap + `100,000` row cap + Worker-isolated parsing + Abort/Terminate timeout. |
| **T3** | **Spreadsheet parser CVEs (Prototype Pollution / ReDoS)** | Uploading crafted `.xlsx` triggers known bugs in stale npm `xlsx@0.18.5` or `exceljs`. | **Ban `xlsx@0.18.5`.** Pin SheetJS `0.20.3` CDN tarball (with lockfile hash verification) *or* `read-excel-file` + `write-excel-file` (per Phase 1 spike). Keep `Object.freeze` awareness / strict key validation via Zod; run inside isolated Worker. |
| **T4** | **CSV / Excel Formula Injection** | Supplier name `=HYPERLINK("http://evil","Click")` or `=CMD\|...` executes when user opens Takhti's exported report in Excel/LibreOffice. | Rule `TKT-SEC-001`: neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` by prefixing `'` in CSV exports and forcing string cell type (`t: 's'`) in XLSX exports. Unit-tested on every export builder. |
| **T5** | **XSS via untrusted CSV / JSON fields** | Supplier name or invoice description contains `<img src=x onerror=alert(1)>` or `javascript:` URI. | React escapes text nodes by default; **strictly forbid `dangerouslySetInnerHTML`**; validate any generated link (`gst.gov.in`, `wa.me`) against strict allowlisted `https://` scheme; sanitize filenames before download/zip entry. |
| **T6** | **ZIP Slip / unsafe filenames (Tool #8)** | Invoice number `../../etc/passwd` or `CON.pdf` breaks OS extraction. | Sanitize every generated PDF filename to `[A-Za-z0-9._-]` (max 80 chars), strip leading dots/slashes, deduplicate colliding filenames inside ZIP (`INV-001_2.pdf`). |
| **T7** | **Fake PDF Redaction (Tool #9)** | Drawing a black box over PDF text with `pdf-lib` leaves hidden text selectable, searchable, and extractable in copy-paste! | **Destructive raster flatten** via `pdfjs-dist` → `<canvas>` → solid opaque box → new image-only PDF with stripped metadata/info dictionary. Unit test verifying `pdfjs` text extraction returns `""` over redacted regions! |
| **T8** | **Shared-device local data residue** | User works on a cybercafé or shared office PC and leaves seller profile or column mappings behind. | Invoice data stays in RAM only (cleared on refresh/close). Seller profile in `localStorage` is **opt-in** only. One-click **"Clear all local data"** button wipes `localStorage` + caches. |
| **T9** | **Supply-chain / lookalike clone attack** | Lookalike domain mimics Takhti to harvest sensitive GST files (mirroring JellyKit copycat risk). | Single canonical GitHub repo (MIT) + canonical URL printed in README/footer + deterministic builds + strict CSP + public verification instructions. |

---

## 2. Production HTTP Headers (`apps/web/public/_headers`)

```text
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
```

*Why `style-src 'unsafe-inline'`?* Only if required by React/virtualizer inline row positioning styles (`transform` / `height`). Tighten further only after verifying production build renders cleanly. Never loosen `connect-src`, `script-src`, or `object-src`.

---

## 3. Dependency & CI Hygiene

- Run `pnpm audit --audit-level=high` in CI (fail on high/critical except documented, mitigated items).
- Automated check grepping `package.json` / `pnpm-lock.yaml` to ensure `xlsx@0.18.5` never sneaks in transitively.
- Lockfile committed; CI runs `pnpm install --frozen-lockfile`.
- Zero post-install scripts for untrusted deps unless explicitly reviewed.
- External links (`gst.gov.in`, `wa.me`, GitHub) MUST include `rel="noopener noreferrer"`.

---

## 4. User-Verifiable Privacy Checklist (Published in README & App Popover)

1. Open Takhti once → wait for green `● Offline ready` indicator.
2. Disconnect Wi-Fi / enable Airplane Mode (or DevTools → Network → Offline).
3. Drop your file and run any tool — everything works identically.
4. Inspect DevTools → **Network** tab: confirm **0 outbound requests** contain file names or contents.
5. Inspect source on GitHub (MIT) or build locally with `pnpm install && pnpm --filter @takhti/web build`.
