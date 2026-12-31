# Security Policy

Takhti processes sensitive financial/GST spreadsheets **100% locally in the browser** with no backend server.

## Built-in Protections

- Strict per-route SHA-256 `Content-Security-Policy` (`connect-src 'self'`, zero `'unsafe-inline'` in `script-src`)
- Banned frozen/vulnerable `xlsx@0.18.x` from npm (enforced by `scripts/check-banned-deps.mjs`)
- CSV & XLSX formula-injection neutralization (`TKT-SEC-001`)
- ZIP-slip filename sanitization (`sanitizeFilename` / `deduplicateFilename`)
- Destructive raster-flattened PDF redaction (strips underlying selectable text)
- Hard file-size (`25 MB`) and row-count (`100,000`) guards

## Reporting a Vulnerability

Please **do not** open a public issue containing real GSTINs, invoices, or exploitable payloads targeting users. Report privately to repository maintainers with minimal reproduction steps and a synthetic fixture.
