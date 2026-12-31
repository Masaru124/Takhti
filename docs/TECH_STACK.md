# TECH_STACK.md — Stack Decisions & ADRs

> **Core Constraint:** Static, zero-backend, zero-telemetry, offline-first PWA running heavy parsing inside Web Workers, with a pure zero-DOM TypeScript rule engine.
> **Last Updated:** 2026-12-31

---

## 1. Stack Summary

| Layer | Choice | Why |
| :--- | :--- | :--- |
| **Monorepo** | `npm` workspaces *(switched from `pnpm` — `pnpm` not preinstalled; Node `26.13.0` + npm `12.2.3` available locally)* | Zero extra install, strict workspace scripts, clean `@takhti/core` + `apps/web` split. |
| **Language** | TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) | Essential for financial/tax data parsing where `undefined` fields in JSON/Excel cause silent bugs. |
| **Core Engine** | `@takhti/core` — pure TypeScript, zero DOM/Node APIs | Runs identically in Browser, Web Workers, Vitest, Node CLI, and future local MCP. |
| **Frontend Build** | **Next.js (App Router, `output: 'export'`)** | User-selected stack (2026-12-31). Pre-renders real static HTML per tool route for SEO; zero SSR/API routes/middleware used. Pair with **build-time SHA-256 CSP hash generator** for Next.js inline hydration scripts (see ADR-007). |
| **UI Framework** | React 19 + Next.js App Router | Widest open-source contributor pool in India; clean route-level code splitting & static SEO metadata per tool. |
| **Styling** | Tailwind CSS v4 (CSS-first `@theme` tokens) + self-hosted fonts (`woff2`) | Zero external font CDN requests (strict CSP compliant!); fast, crisp Touchstone Ledger tokens. |
| **Icons** | `lucide-react` (tree-shaken SVG) | Clean, lightweight, zero network calls. |
| **CSV Parsing** | `papaparse` | Battle-tested streaming/quoted CSV parser, handles BOM, weird delimiters, and line endings. |
| **XLSX / XLS Parsing & Export** | **ADR-002 below** — pinned **SheetJS `0.20.3` CDN tarball** (with checksum verification + Worker isolation) *pending Phase 1 spike vs. `read-excel-file` + `write-excel-file`* | Avoids npm's frozen/vulnerable `xlsx@0.18.5` AND ExcelJS's heavy bundle + 2026 CVEs. |
| **PDF Generation** | `pdf-lib` (lazy-loaded on T02/T08/T09/T11 only) | Pure JS, zero backend, works offline, crisp vector text + tables + watermarks. |
| **PDF Raster / Inspection (T09 Redaction)** | `pdfjs-dist` (lazy-loaded on T09 only) | Needed for rendering pages to Canvas so **true destructive redaction** strips underlying selectable text (not just drawing a black rectangle!). |
| **QR Codes (T08 UPI QR)** | `qrcode` (small pure-JS SVG/Canvas generator) | Local UPI intent URI QR rendering (`upi://pay?...`). |
| **ZIP Bundling (T08)** | `fflate` (preferred over `jszip`) | Tiny (~8 kB gzipped), fast, zero legacy deps, synchronous & streaming zip creation. |
| **Table Virtualization** | `@tanstack/react-table` + `@tanstack/react-virtual` | Renders 50,000+ rows smoothly without freezing the DOM. |
| **Schema Validation** | `zod` (for GST portal JSON + saved `localStorage` mappings) | Explicit, debuggable runtime validation on untrusted JSON files. |
| **Offline / PWA** | Hand-authored lightweight Service Worker (`public/sw.js` generated with build asset manifest) | Deterministic zero-dependency SW caching all exported static routes/assets for full Wi-Fi-off use without Serwist/Webpack conflicts. |
| **Testing** | `vitest` (unit, rule, fixture, property tests) + `@playwright/test` (E2E, offline mode, zero-network & CSP assertions) | Executable verification per `AGENTS.md`. |
| **Lint / Format** | `biome` (or ESLint + Prettier — pick Biome for single fast binary) | Fast, minimal config, easy CI gate. |
| **Hosting & CI** | **Cloudflare Pages** + **GitHub Actions** | Static edge hosting, generous/unmetered static bandwidth (avoids Vercel Hobby pause), native `_headers` CSP support. |

---

## 2. Key Architecture Decision Records (ADRs)

### ADR-001: Cloudflare Pages over Vercel Hobby
- **Context:** `jellykit.site` experienced a Vercel workspace pause during a viral spike and migrated to Cloudflare.
- **Decision:** Deploy `apps/web/dist` as pure static assets on **Cloudflare Pages** with `public/_headers` setting strict CSP and security headers. Also keep builds portable so **GitHub Pages** works as a zero-change mirror.
- **Trade-off:** No serverless edge functions used (which we intentionally don't want anyway — zero backend!).

### ADR-002: Spreadsheet Library — Ban `xlsx@0.18.5` & Avoid `ExcelJS` Bloat
- **Context:**
  - `xlsx@0.18.5` on npm has been frozen since March 2022 with unpatched **CVE-2023-30533** (Prototype Pollution) and **CVE-2024-22363** (ReDoS).
  - `ExcelJS` (≤4.4.0) pulls heavy Node polyfills into browser bundles and suffered multiple 2026 CVEs (**CVE-2026-78207** Prototype Pollution, **CVE-2026-128342/343** DoS/path traversal).
- **Decision:**
  - **Explicitly ban `xlsx@0.18.5` from npm** in CI / dependency review.
  - **Primary candidate:** Pin **SheetJS `0.20.3`** directly from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (verified via lockfile integrity hash; **handles legacy `.xls` exports from older Tally installations!**), always isolated inside a Web Worker with strict file-size (25 MB) and row-count (100k) caps.
  - **Phase 1 Spike Alternative:** Evaluate `read-excel-file` + `write-excel-file` (pure npm, lightweight, no `.xls` support). Only pick the alternative if real Tally/Zoho user fixtures confirm `.xls` is unnecessary.
- **Verification action required at Phase 1 start:** Download/install tarball, verify exact SHA-512 hash, check Vite production chunking inside a Worker, and run `pnpm audit`.

### ADR-003: Integer Paisa Arithmetic for All Money & Tax Math
- **Context:** IEEE-754 floating-point math (`0.1 + 0.2 = 0.30000000000000004`) causes spurious `₹0.01` rounding errors in GST split checks and reconciliation totals.
- **Decision:** Represent all monetary amounts inside `@takhti/core` as **integer paisa** (`number` safe up to ₹90 trillion, or `bigint` helper if ever needed), converting strings like `"1,25,000.50"` via strict decimal string parsing (`parseRupeesToPaisa`), never `parseFloat(str) * 100`.
- **Rounding helper:** Explicit half-up rounding function (`roundHalfUp`) with documented unit tests for odd-paisa CGST/SGST splits (e.g., 18% of ₹100.05).

### ADR-004: Zero External Runtime Dependencies (Self-Hosted Fonts, Zero Analytics)
- **Context:** Google Fonts CDN, analytics scripts, and error trackers leak user IP/referrer and weaken CSP.
- **Decision:** Bundle `woff2` subsets locally inside `apps/web/public/fonts/` (or system font stack fallback if keeping initial bundle ultra-slim). Zero analytics, zero Sentry, zero cookies. Enforce `connect-src 'self'` in `_headers`.

### ADR-005: `fflate` over `jszip`
- **Context:** Tool #8 zips generated PDFs locally. `jszip` is larger and carries older dependency chains.
- **Decision:** Use `fflate` (~8 kB gzipped, zero deps, pure TypeScript).

### ADR-006: Destructive PDF Redaction (Tool #9) via Canvas Flatten
- **Context:** Drawing a black rectangle over text in `pdf-lib` leaves the underlying text **selectable and extractable** — a severe privacy failure on bank/GST documents!
- **Decision:** For Tool #9's **Redact** mode, render target pages via `pdfjs-dist` to `<canvas>`, paint opaque solid boxes over redacted rects, re-embed the flattened raster image into a new clean PDF (stripping original content stream & metadata). Clearly warn users that redacted pages become image-based and non-searchable.

### ADR-007: Next.js Static Export (`output: 'export'`) with Automated Hash-Based CSP
- **Context:** Originally recommended Vite SPA to avoid Next.js App Router's inline hydration scripts (`self.__next_f.push(...)`) breaking strict CSP without a server nonce. **User explicitly directed (2026-12-31): use Next.js only.**
- **Decision:** Build `apps/web` with **Next.js App Router** configured with `output: 'export'`, `images: { unoptimized: true }`, and zero API routes / Server Actions / middleware.
- **How we preserve strict security & offline support:**
  1. **Zero `'unsafe-inline'` in `script-src`:** A deterministic post-build Node script (`apps/web/scripts/build-csp-and-sw.mjs`) parses every generated `out/**/*.html`, extracts every inline `<script>` body, computes its unique `sha256-...` hashes, and writes `out/_headers` with `Content-Security-Policy: ... script-src 'self' 'wasm-unsafe-eval' 'sha256-...' ...; connect-src 'self'`.
  2. **Zero external CDN/font/telemetry calls:** System font stack + self-hosted assets only (no `next/font/google`!).
  3. **Native module Workers:** Load Workers via `new Worker(new URL('...', import.meta.url))` bundled by Next.js/Webpack cleanly (verified in Phase 1 build!).
  4. **Deterministic offline Service Worker:** Post-build script emits `out/sw.js` precaching the exact list of built HTML/JS/CSS assets in `out/` for 100% Wi-Fi-off operation.
- **Trade-off accepted:** Slightly larger base client bundle than Vite (~80–120 kB extra framework runtime) and must run `build-csp-and-sw.mjs` on every build (automated inside `npm run build`).

---

## 3. Performance & Bundle Budgets

| Metric | Target Budget | How Enforced |
| :--- | :---: | :--- |
| Initial Hub JS (gzipped, excl. lazy tool chunks) | **≤ 120 kB** | Vite build report + CI check |
| Per-tool lazy chunk (T01–T04) | **≤ 40 kB** gz | Route-level `React.lazy` |
| Heavy parser/PDF chunks (SheetJS / `pdf-lib` / `pdfjs-dist`) | Loaded **on demand only** inside Worker / lazy route | Separate dynamic imports |
| 10,000-row CSV/XLSX lint or GSTR-2B diff | **< 2.5 s** off main thread | Web Worker + benchmark fixture |
| Max accepted upload file size | **25 MB** / **100,000 rows** per file | Hard guard before parsing (zip-bomb protection) |
