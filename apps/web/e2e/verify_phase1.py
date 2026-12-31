#!/usr/bin/env python3
"""
Phase 1 end-to-end verification using Python Playwright + real CSP headers from out/_headers.
Tests:
  - Exact production CSP (no unsafe-inline in script-src, connect-src 'self')
  - Zero console errors, zero uncaught page errors, zero securitypolicyviolation events
  - Zero outbound non-localhost requests
  - Hub search, filters, Cmd+K palette, privacy modal, clear localStorage
  - T01 Batch GSTIN Inspector (sample, filters, CSV formula-injection defense, XLSX export, portal link)
  - T02 Sales Register Linter (sample 5+ bugs, header row detection, FY 2023-24 vs 2026-27, line-item mode CSV upload, XLSX export)
  - T04 GST Calculator (exclusive, inclusive, intra vs inter-state, add/remove line, Indian words, CSV export)
  - Real offline Service Worker reload & navigation with context.set_offline(True)
  - Visual screenshots saved to --screenshots dir if supplied
"""
from __future__ import annotations

import argparse
import functools
import http.server
import os
import pathlib
import socketserver
import sys
import tempfile
import threading
import urllib.parse

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[3]
OUT_DIR = ROOT / "apps" / "web" / "out"


def parse_cf_headers(headers_file: pathlib.Path) -> list[tuple[str, str]]:
    headers: list[tuple[str, str]] = []
    for raw_line in headers_file.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("/*") or line.startswith("#"):
            continue
        if ":" in line:
            k, v = line.split(":", 1)
            headers.append((k.strip(), v.strip()))
    return headers


def make_handler(directory: pathlib.Path, extra_headers: list[tuple[str, str]]):
    class CspHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(directory), **kwargs)

        def end_headers(self):
            for k, v in extra_headers:
                self.send_header(k, v)
            super().end_headers()

        def log_message(self, format, *args):
            pass

    return CspHandler


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=pathlib.Path, default=None)
    args = parser.parse_args()

    if not OUT_DIR.exists():
        print(f"ERROR: {OUT_DIR} does not exist. Run npm --workspace=@takhti/web run build first.")
        return 1

    extra_headers = parse_cf_headers(OUT_DIR / "_headers")
    csp_val = next((v for k, v in extra_headers if k.lower() == "content-security-policy"), "")
    print(f"CSP header length: {len(csp_val)} bytes (Cloudflare Pages limit ~2048 bytes)")
    assert "'unsafe-inline'" not in csp_val.split("script-src")[1].split(";")[0], (
        "script-src MUST NOT contain unsafe-inline!"
    )
    assert "connect-src 'self'" in csp_val, "CSP must contain connect-src 'self'!"

    handler = make_handler(OUT_DIR, extra_headers)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()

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

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                accept_downloads=True,
                viewport={"width": 1440, "height": 900},
            )
            page = context.new_page()

            page.add_init_script(
                """
                window.__cspViolations = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                  window.__cspViolations.push({
                    directive: e.violatedDirective,
                    blockedURI: e.blockedURI,
                    sourceFile: e.sourceFile,
                    lineNumber: e.lineNumber,
                    sample: e.sample || ''
                  });
                });
                """
            )

            page.on(
                "console",
                lambda msg: console_errors.append(f"[{msg.type}] {msg.text}")
                if msg.type == "error"
                else None,
            )
            page.on("pageerror", lambda exc: page_errors.append(str(exc)))
            page.on(
                "request",
                lambda req: external_requests.append(req.url)
                if not req.url.startswith((base_url, "blob:", "data:", "about:"))
                else None,
            )

            def collect_csp():
                items = page.evaluate("() => window.__cspViolations || []")
                for it in items:
                    csp_violations.append(f"{page.url} -> {it}")
                page.evaluate("() => { window.__cspViolations = []; }")

            # --- 1. Hub page ---
            print("\n1. Testing Hub (/) & Shell...")
            page.goto(f"{base_url}/", wait_until="networkidle")
            collect_csp()
            body = page.inner_text("body")
            check("Takhti" in body, "Hub renders Takhti brand")
            check("Batch GSTIN Inspector" in body, "Hub shows T01")
            check("Sales Register Pre-Flight Linter" in body, "Hub shows T02")
            check("GST Split & Multi-Line Calculator" in body, "Hub shows T04")
            check("Purchase Register ↔ GSTR-2B / IMS Diff" in body, "Hub shows T05 roadmap card")

            # Wait briefly for SW registration
            page.wait_for_timeout(1200)
            header_text = page.inner_text("header")
            check("0 uploads · Offline ready" in header_text, f"Service Worker active in header (got: {header_text!r})")

            # Filter pills
            page.get_by_role("button", name="Reconcile & Aging").click()
            check("Batch GSTIN Inspector" not in page.inner_text("main"), "Cluster filter hides unrelated tools")
            page.get_by_role("button", name="All Tools (11)").click()

            # Search
            search_box = page.get_by_placeholder("Search GSTIN, Rule 46, 2B, HSN...")
            search_box.fill("rule 46")
            check("Sales Register Pre-Flight Linter" in page.inner_text("main"), "Hub search matches T02")
            search_box.fill("")

            # Cmd+K palette
            page.keyboard.press("Control+k")
            check(page.get_by_role("dialog", name="Command palette").is_visible(), "Cmd+K palette opens")
            page.keyboard.press("Escape")
            check(page.get_by_role("dialog", name="Command palette").count() == 0, "Esc closes Cmd+K palette")

            # Privacy modal
            page.locator("header button", has_text="0 uploads").click()
            check(page.get_by_role("dialog").is_visible(), "Privacy modal opens")
            check("connect-src 'self'" in page.get_by_role("dialog").inner_text(), "Privacy modal documents connect-src 'self'")
            page.get_by_role("button", name="Done").click()

            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "hub.png"), full_page=True)

            # --- 2. T01 Batch GSTIN Inspector ---
            print("\n2. Testing T01 Batch GSTIN Inspector...")
            page.get_by_role("link", name="Open tool").first.click()
            page.wait_for_url("**/tools/gstin-inspector/")
            page.wait_for_load_state("networkidle")
            collect_csp()
            page.get_by_role("button", name="Load sample").click()
            t01_text = page.inner_text("main")
            check("TKT-GSTIN-002" in t01_text, "T01 flags discontinued state code 25")
            check("TKT-GSTIN-004" in t01_text, "T01 flags bad Mod-36 checksum")
            check("TKT-GSTIN-006" in t01_text, "T01 flags duplicate GSTIN")
            check("TKT-GSTIN-001" in t01_text, "T01 flags short GSTIN")
            check("Ladakh" in t01_text, "T01 recognizes state code 38 Ladakh")

            # Formula injection test in T01 CSV export
            page.locator("#gstin-input").fill("=HYPERLINK(\"http://evil\")\n27AAPFU0939F1ZV")
            with page.expect_download() as dl_info:
                page.get_by_role("button", name="Export CSV").click()
            csv_path = pathlib.Path(dl_info.value.path())
            csv_content = csv_path.read_text(encoding="utf-8-sig")
            check("'=HYPERLINK" in csv_content, f"T01 CSV neutralizes formula injection (snippet: {csv_content[:120]!r})")

            # Restore sample and verify XLSX export
            page.get_by_role("button", name="Load sample").click()
            with page.expect_download() as xdl_info:
                page.get_by_role("button", name="Export XLSX").click()
            xlsx_path = pathlib.Path(xdl_info.value.path())
            check(xlsx_path.stat().st_size > 1000, f"T01 XLSX export non-empty ({xlsx_path.stat().st_size} bytes)")

            # Check live portal link attributes
            live_link = page.get_by_role("link", name="Live").first
            check(
                live_link.get_attribute("href") == "https://services.gst.gov.in/services/searchtp"
                and "noopener" in (live_link.get_attribute("rel") or ""),
                "T01 Live portal link has official URL + noopener",
            )
            collect_csp()
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t01.png"), full_page=True)

            # --- 3. T02 Sales Register Pre-Flight Linter ---
            print("\n3. Testing T02 Sales Register Pre-Flight Linter...")
            page.goto(f"{base_url}/tools/sales-linter/", wait_until="networkidle")
            collect_csp()
            page.get_by_role("button", name="Try with sample register").click()
            t02_text = page.inner_text("main")
            check("Detected header on row 4" in t02_text, "T02 auto-detects Tally header row 4")
            for rid in ["TKT-POS-001", "TKT-INV-004", "TKT-GSTIN-004", "TKT-HSN-001", "TKT-TAX-001", "TKT-INV-006"]:
                check(rid in t02_text, f"T02 sample catches {rid}")
            check("TKT-GSTIN-003" not in t02_text, "T02 clean sample rows emit zero bogus PAN-char warnings")
            check("Invoice Value (Total)" in t02_text and "SGST / UTGST" in t02_text and "CGST" in t02_text, "T02 column mapper shows ALL fields (not truncated at 16)")
            check("₹23,600.00" in t02_text and "₹23,500.00" in t02_text, "T02 uses Indian rupee formatting in findings")
            check("Section 74A" in t02_text, "T02 defaults to Section 74A for FY 2026-27")

            # Switch FY to 2023-24
            fy_select = page.locator("select").nth(2)
            fy_select.select_option("2023")
            check("Section 73" in page.inner_text("main"), "T02 switches statute context to Section 73 for FY 2023-24")
            fy_select.select_option("2026")

            # Upload real temp CSV with duplicate invoice rows -> toggle line-item mode
            with tempfile.NamedTemporaryFile(mode="w", suffix=".csv", delete=False, encoding="utf-8") as tf:
                tf.write(
                    "Invoice No,Invoice Date,Recipient GSTIN,Place of Supply,HSN/SAC,Taxable Value,IGST,CGST,SGST,Invoice Value\n"
                    "INV-1,10-04-2026,27AAPFU0939F1ZV,27,9983,1000,0,90,90,1180\n"
                    "INV-1,10-04-2026,27AAPFU0939F1ZV,27,9983,2000,0,180,180,2360\n"
                )
                tmp_csv = pathlib.Path(tf.name)
            try:
                page.locator('input[type="file"]').set_input_files(str(tmp_csv))
                page.wait_for_timeout(300)
                check("TKT-INV-003" in page.inner_text("main"), "T02 flags duplicate INV-1 in single-row mode")
                page.get_by_label("Multiple line items per invoice").check()
                check("TKT-INV-003" not in page.inner_text("main"), "T02 clears duplicate error in line-item mode")
            finally:
                tmp_csv.unlink(missing_ok=True)

            # Back to sample & test XLSX export
            page.get_by_role("button", name="Try with sample register").click()
            with page.expect_download() as t02_dl:
                page.get_by_role("button", name="Export XLSX").click()
            check(pathlib.Path(t02_dl.value.path()).stat().st_size > 1000, "T02 XLSX export non-empty")
            collect_csp()
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t02.png"), full_page=True)

            # --- 4. T04 GST Calculator ---
            print("\n4. Testing T04 GST Split & Multi-Line Calculator...")
            page.goto(f"{base_url}/tools/gst-calculator/", wait_until="networkidle")
            collect_csp()
            t04_text = page.inner_text("main")
            check("₹29,500.00" in t04_text, "T04 exclusive 25k @ 18% = ₹29,500.00")
            check("Rupees Twenty Nine Thousand Five Hundred Only" in t04_text, "T04 renders Indian rupee words")

            # Inter-state 27 -> 29
            page.locator("select").nth(1).select_option("29")
            check("Inter-State (IGST)" in page.inner_text("main"), "T04 switches to IGST for inter-state")

            # Tax Inclusive 118 @ 18% -> Taxable 100.00
            page.locator('input[type="text"]').nth(1).fill("118")
            page.get_by_role("button", name="Tax Inclusive").click()
            t04_inc = page.inner_text("main")
            check("₹100.00" in t04_inc and "₹18.00" in t04_inc, "T04 inclusive ₹118 @ 18% -> Taxable ₹100.00 / IGST ₹18.00")

            # Add line & export CSV
            page.get_by_role("button", name="Add line item").click()
            with page.expect_download() as t04_dl:
                page.get_by_role("button", name="CSV").click()
            check(pathlib.Path(t04_dl.value.path()).stat().st_size > 80, "T04 CSV export non-empty")
            collect_csp()
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t04.png"), full_page=True)

            # --- 5. Real Offline Mode Test ---
            print("\n5. Testing TRUE Offline Mode (context.set_offline(True))...")
            context.set_offline(True)
            page.goto(f"{base_url}/", wait_until="domcontentloaded")
            page.wait_for_timeout(500)
            check("Check your GST paperwork locally" in page.inner_text("main"), "Offline Hub reloads cleanly from SW")
            page.goto(f"{base_url}/tools/gstin-inspector/", wait_until="domcontentloaded")
            page.wait_for_timeout(400)
            page.get_by_role("button", name="Load sample").click()
            check("TKT-GSTIN-004" in page.inner_text("main"), "Offline T01 runs sample cleanly")
            page.goto(f"{base_url}/tools/sales-linter/", wait_until="domcontentloaded")
            page.wait_for_timeout(400)
            page.get_by_role("button", name="Try with sample register").click()
            check("TKT-POS-001" in page.inner_text("main"), "Offline T02 runs sample cleanly")
            page.goto(f"{base_url}/tools/gst-calculator/", wait_until="domcontentloaded")
            page.wait_for_timeout(400)
            check("₹29,500.00" in page.inner_text("main"), "Offline T04 computes cleanly")
            collect_csp()

            browser.close()
    finally:
        httpd.shutdown()

    print("\n=== RUNTIME TELEMETRY ===")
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
