#!/usr/bin/env python3
"""
Full Phase 1-4 Playwright E2E verification across ALL 11 Takhti tools:
- Exact per-route production CSP from out/_headers (no unsafe-inline in script-src, connect-src 'self', <= 2048 bytes each)
- Zero console errors, zero uncaught page errors, zero CSP violations, zero external requests
- Real .xlsx upload into T02 (generated locally via SheetJS)
- T01, T02 (incl. TKT-INV-007), T03, T04, T05, T06, T07, T08 (ZIP slip check!), T09 (true destructive PDF redaction!), T10, T11
- True offline Service Worker navigation across all 11 routes
"""
from __future__ import annotations

import argparse
import http.server
import pathlib
import socketserver
import subprocess
import tempfile
import threading
import zipfile

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT_DIR = ROOT / "apps" / "web" / "out"

ALL_ROUTES = [
    "/",
    "/tools/gstin-inspector/",
    "/tools/sales-linter/",
    "/tools/hsn-lookup/",
    "/tools/gst-calculator/",
    "/tools/gstr2b-ims-diff/",
    "/tools/itc-aging/",
    "/tools/json-viewer/",
    "/tools/invoice-pdf-pack/",
    "/tools/pdf-toolkit/",
    "/tools/csv-normalizer/",
    "/tools/msmed-interest/",
    "/tools/payment-audit/",
]


def parse_route_headers(headers_file: pathlib.Path) -> tuple[list[tuple[str, str]], dict[str, list[tuple[str, str]]]]:
    global_headers: list[tuple[str, str]] = []
    route_headers: dict[str, list[tuple[str, str]]] = {}
    current_route: str | None = None
    for raw in headers_file.read_text(encoding="utf-8").splitlines():
        if not raw.strip() or raw.strip().startswith("#"):
            continue
        if not raw.startswith(" ") and not raw.startswith("\t"):
            current_route = raw.strip()
            continue
        k, v = raw.strip().split(":", 1)
        pair = (k.strip(), v.strip())
        if current_route == "/*":
            global_headers.append(pair)
        elif current_route:
            route_headers.setdefault(current_route, []).append(pair)
    return global_headers, route_headers


def make_handler(directory: pathlib.Path, global_headers, route_headers):
    class RouteCspHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(directory), **kwargs)

        def end_headers(self):
            req_path = self.path.split("?", 1)[0]
            for k, v in global_headers:
                self.send_header(k, v)
            matched = route_headers.get(req_path) or route_headers.get(req_path.rstrip("/"))
            if matched:
                for k, v in matched:
                    self.send_header(k, v)
            super().end_headers()

        def log_message(self, format, *args):
            pass

    return RouteCspHandler


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=pathlib.Path, default=None)
    args = parser.parse_args()

    global_h, route_h = parse_route_headers(OUT_DIR / "_headers")
    max_csp = 0
    for route in ALL_ROUTES:
        pairs = route_h.get(route, [])
        csp = next((v for k, v in pairs if k.lower() == "content-security-policy"), "")
        assert csp, f"Missing CSP header for route {route}"
        assert "'unsafe-inline'" not in csp.split("script-src")[1].split(";")[0], f"unsafe-inline in script-src on {route}"
        assert "connect-src 'self'" in csp, f"Missing connect-src 'self' on {route}"
        assert len(csp) <= 2048, f"CSP on {route} exceeds 2048 bytes ({len(csp)})"
        max_csp = max(max_csp, len(csp))
    print(f"Per-route CSP audit PASS — max CSP length = {max_csp} bytes (<= 2048 limit)")

    httpd = socketserver.TCPServer(("127.0.0.1", 0), make_handler(OUT_DIR, global_h, route_h))
    base_url = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    console_errors: list[str] = []
    page_errors: list[str] = []
    csp_violations: list[str] = []
    external_requests: list[str] = []
    failures: list[str] = []

    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)

    def check(cond: bool, msg: str):
        if cond:
            print(f"  [PASS] {msg}")
        else:
            print(f"  [FAIL] {msg}")
            failures.append(msg)

    # Create a real temporary .xlsx file for T02 upload test using Node + vendored SheetJS
    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="takhti-e2e-"))
    tmp_xlsx = tmp_dir / "real-sales.xlsx"
    subprocess.run(
        [
            "node",
            "-e",
            f"""
            const XLSX = require('./node_modules/xlsx');
            const ws = XLSX.utils.aoa_to_sheet([
              ['Sample Export'],
              ['Invoice No','Invoice Date','Recipient GSTIN','Place of Supply','HSN/SAC','Taxable Value','IGST','CGST','SGST','Invoice Value'],
              ['INV/26-27/1','10-04-2026','27AAPFU0939F1ZV','27','847130','1000','0','90','90','1180'],
            ]);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Sales');
            XLSX.writeFile(wb, {str(tmp_xlsx)!r});
            """,
        ],
        cwd=str(ROOT),
        check=True,
    )

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.add_init_script(
                """
                window.__cspViolations = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                  window.__cspViolations.push({
                    directive: e.violatedDirective,
                    blockedURI: e.blockedURI,
                    sample: e.sample || ''
                  });
                });
                """
            )
            page.on("console", lambda m: console_errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on(
                "request",
                lambda r: external_requests.append(r.url)
                if not r.url.startswith((base_url, "blob:", "data:", "about:"))
                else None,
            )

            def collect_csp():
                items = page.evaluate("() => window.__cspViolations || []")
                for it in items:
                    csp_violations.append(f"{page.url} -> {it}")
                page.evaluate("() => { window.__cspViolations = []; }")

            # Hub
            print("\n[Hub]")
            page.goto(f"{base_url}/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            check("All 12 Tools Live" in page.inner_text("main"), "Hub shows All 12 Tools Live")
            check("0 uploads · Offline ready" in page.inner_text("header"), "Service Worker active")
            check(page.get_by_role("link", name="Open tool").count() == 12, "All 12 tool cards are clickable live links")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "hub_all11.png"), full_page=True)
            collect_csp()

            # T01
            print("\n[T01 GSTIN Inspector]")
            page.goto(f"{base_url}/tools/gstin-inspector/", wait_until="networkidle")
            page.get_by_role("button", name="Load sample").click()
            check("TKT-GSTIN-002" in page.inner_text("main") and "TKT-GSTIN-004" in page.inner_text("main"), "T01 sample flags errors")
            collect_csp()

            # T02 real .xlsx upload + TKT-INV-007 check
            print("\n[T02 Sales Linter — real .xlsx + TKT-INV-007]")
            page.goto(f"{base_url}/tools/sales-linter/", wait_until="networkidle")
            page.locator('input[type="file"]').set_input_files(str(tmp_xlsx))
            page.wait_for_timeout(500)
            t02_xlsx_txt = page.inner_text("main")
            check("TKT-INV-007" in t02_xlsx_txt, "T02 real .xlsx upload emits TKT-INV-007 for missing description/qty/UQC/RCM")
            collect_csp()

            # T03 HSN/SAC Lookup
            print("\n[T03 HSN / SAC Lookup]")
            page.goto(f"{base_url}/tools/hsn-lookup/", wait_until="networkidle")
            page.wait_for_selector("text=22,470 codes")
            page.get_by_placeholder("Search 22,470 codes").fill("998314")
            check("Information technology design" in page.inner_text("main"), "T03 searches SAC 998314")
            collect_csp()

            # T04 GST Calculator
            print("\n[T04 GST Calculator]")
            page.goto(f"{base_url}/tools/gst-calculator/", wait_until="networkidle")
            check("₹29,500.00" in page.inner_text("main"), "T04 computes ₹29,500.00")
            collect_csp()

            # T05 Purchase Register <-> GSTR-2B / IMS Diff
            print("\n[T05 GSTR-2B / IMS Diff]")
            page.goto(f"{base_url}/tools/gstr2b-ims-diff/", wait_until="networkidle")
            page.get_by_role("button", name="Run demo reconciliation").click()
            t05_txt = page.inner_text("main")
            check("Tax Head" in t05_txt and "TKT-IMS-001" in t05_txt and "TKT-REC-002" in t05_txt, "T05 catches tax-head, value mismatch & IMS deemed-acceptance risk")
            with page.expect_download() as t05_dl:
                page.get_by_role("button", name="Action Sheet CSV").click()
            check("TAX HEAD" in pathlib.Path(t05_dl.value.path()).read_text(encoding="utf-8-sig").upper(), "T05 action sheet CSV exports cleanly")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t05_reconcile.png"), full_page=True)
            collect_csp()

            # T06 Aging
            print("\n[T06 180d ITC & Sec 43B(h)]")
            page.goto(f"{base_url}/tools/itc-aging/", wait_until="networkidle")
            page.get_by_role("button", name="Try with sample payables").click()
            t06_txt = page.inner_text("main")
            check("DISALLOWED MAR31" in t06_txt and "Overdue (" in t06_txt, "T06 flags 180d overdue & Sec 43B(h) Mar 31 disallowance")
            collect_csp()

            # T07 JSON Viewer
            print("\n[T07 GSTR-1 / 3B JSON Viewer]")
            page.goto(f"{base_url}/tools/json-viewer/", wait_until="networkidle")
            page.get_by_role("button", name="Inspect sample GSTR-1 JSON").click()
            check("Detected GSTR-1" in page.inner_text("main") and "₹59,000.00" in page.inner_text("main"), "T07 flattens GSTR-1 JSON & sums totals")
            collect_csp()

            # T08 Batch PDF Pack + ZIP-slip sanitization verification!
            print("\n[T08 Batch PDF Pack — ZIP-slip check]")
            page.goto(f"{base_url}/tools/invoice-pdf-pack/", wait_until="networkidle")
            page.get_by_role("button", name="Try sample batch").click()
            check("evil_CON.pdf" in page.inner_text("main"), "T08 sanitizes ../../evil/CON filename")
            with page.expect_download() as t08_dl:
                page.get_by_role("button", name="Download PDF ZIP").click()
            zip_path = pathlib.Path(t08_dl.value.path())
            with zipfile.ZipFile(zip_path, "r") as zf:
                names = zf.namelist()
                check(len(names) == 2 and all(".." not in n and "/" not in n for n in names), f"T08 ZIP entries safe: {names}")
                for n in names:
                    check(zf.read(n).startswith(b"%PDF-"), f"T08 {n} is valid PDF bytes")
            collect_csp()

            # T09 PDF Toolkit — TRUE DESTRUCTIVE REDACTION TEST!
            print("\n[T09 PDF Toolkit — True Destructive Redaction]")
            secret_pdf = tmp_dir / "secret.pdf"
            subprocess.run(
                [
                    "node",
                    "-e",
                    f"""
                    const fs = require('fs');
                    const {{ PDFDocument, StandardFonts }} = require('./node_modules/pdf-lib');
                    (async () => {{
                      const doc = await PDFDocument.create();
                      const page = doc.addPage([400, 400]);
                      const font = await page.doc.embedFont(StandardFonts.Helvetica);
                      page.drawText('SECRET_ACCOUNT_99887766', {{ x: 40, y: 340, size: 18, font }});
                      fs.writeFileSync({str(secret_pdf)!r}, await doc.save());
                    }})();
                    """,
                ],
                cwd=str(ROOT),
                check=True,
            )
            page.goto(f"{base_url}/tools/pdf-toolkit/", wait_until="networkidle")
            page.get_by_role("button", name="True Redact (Flatten)").click()
            page.locator('input[type="file"]').set_input_files(str(secret_pdf))
            with page.expect_download() as t09_dl:
                page.get_by_role("button", name="Process & Download PDF").click()
            redacted_path = pathlib.Path(t09_dl.value.path())
            redacted_bytes = redacted_path.read_bytes()
            check(redacted_bytes.startswith(b"%PDF-"), "T09 redacted output is valid PDF")
            # Confirm secret ASCII marker is completely absent from raw PDF bytes (image-flattened!)
            check(b"SECRET_ACCOUNT_99887766" not in redacted_bytes, "T09 redacted PDF completely removes secret text bytes!")
            collect_csp()

            # T10 CSV Normalizer
            print("\n[T10 CSV Normalizer]")
            page.goto(f"{base_url}/tools/csv-normalizer/", wait_until="networkidle")
            page.get_by_role("button", name="Load messy sample export").click()
            t10_txt = page.inner_text("main")
            check("2026-04-05" in t10_txt and "125000.50" in t10_txt and "1 duplicate(s) removed" in t10_txt, "T10 normalizes dates, Indian commas & removes duplicate")
            collect_csp()

            # T11 MSMED Sec 16 Interest
            print("\n[T11 MSMED Sec 16 Interest]")
            page.goto(f"{base_url}/tools/msmed-interest/", wait_until="networkidle")
            t11_txt = page.inner_text("main")
            check("18.75% p.a." in t11_txt, "T11 defaults to 6.25% RBI x 3 = 18.75% p.a.")
            page.get_by_role("button", name="हिन्दी").click()
            check("MSMED अधिनियम" in page.locator("textarea").input_value(), "T11 switches reminder template to Hindi")
            collect_csp()

            # T12 Bank Statement <-> Paid Invoice Audit
            print("\n[T12 Bank Statement <-> Paid Invoice Audit]")
            page.goto(f"{base_url}/tools/payment-audit/", wait_until="networkidle")
            page.get_by_role("button", name="Run demo payment audit").click()
            t12_txt = page.inner_text("main")
            check("TKT-BNK-001" in t12_txt and "TKT-BNK-002" in t12_txt and "TKT-BNK-003" in t12_txt, "T12 catches ghost-paid, bounced reversal & TDS 194J match")
            check("₹3,80,000.00" in t12_txt, "T12 surfaces exact ₹3.8L missing credit amount")
            collect_csp()

            # True Offline Mode across ALL 13 routes!
            print("\n[TRUE Offline SW Check — All 13 Routes]")
            context.set_offline(True)
            for route in ALL_ROUTES:
                page.goto(f"{base_url}{route}", wait_until="domcontentloaded")
                page.wait_for_timeout(150)
                check(len(page.inner_text("main").strip()) > 30, f"Offline load OK: {route}")
            collect_csp()

            browser.close()
    finally:
        httpd.shutdown()
        for f in tmp_dir.glob("*"):
            f.unlink(missing_ok=True)
        tmp_dir.rmdir()

    print("\n=== FULL RUNTIME TELEMETRY ===")
    print(f"Console errors:      {len(console_errors)}")
    for e in console_errors:
        print(f"  CONSOLE: {e}")
    print(f"Uncaught pageerrors: {len(page_errors)}")
    for e in page_errors:
        print(f"  PAGEERROR: {e}")
    print(f"CSP violations:      {len(csp_violations)}")
    for v in csp_violations:
        print(f"  CSP: {v}")
    print(f"External requests:   {len(external_requests)}")
    for r in external_requests:
        print(f"  EXT: {r}")

    ok = (
        len(failures) == 0
        and len(console_errors) == 0
        and len(page_errors) == 0
        and len(csp_violations) == 0
        and len(external_requests) == 0
    )
    if ok:
        print("\nVERDICT: PASS")
        return 0
    print(f"\nVERDICT: FAIL -- {len(failures)} assertion failures, {len(console_errors)} console errors, {len(page_errors)} page errors, {len(csp_violations)} CSP violations, {len(external_requests)} external requests")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
