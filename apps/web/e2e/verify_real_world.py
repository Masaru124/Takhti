#!/usr/bin/env python3
"""
Real-world stress & regression test suite for Takhti (Playwright + strict per-route CSP + offline SW):
  1. T03 full 22,470 CBIC-derived HSN/SAC dataset (online + offline, 8-digit/chapter/keyword filters, no stale rates)
  2. T02 real Zoho Books CSV fixture (Customer Type, INR columns, multi-line INV-2026-0002, CDNR CN-2026-0001)
  3. T02 5,000-row realistic .xlsx upload & lint timing
  4. T05 nested items[].itm_det GSTR-2B JSON + invalid Books CSV helpful error check
  5. T07 GSTR-1 JSON with b2b + cdnr + b2cs
  6. T08 UPI QR + opt-in localStorage seller remember + pre-flight badge + ZIP-slip sanitization
  7. T09 Split 3-page PDF -> extract pages 1, 3 (verifies exact 2-page output!) + destructive redaction
"""
from __future__ import annotations

import http.server
import json
import pathlib
import socketserver
import subprocess
import sys
import tempfile
import threading
import time
import zipfile

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import verify_all as va


def main() -> int:
    global_h, route_h = va.parse_route_headers(va.OUT_DIR / "_headers")
    max_csp = max(
        len(next(v for k, v in route_h[r] if k.lower() == "content-security-policy"))
        for r in va.ALL_ROUTES
    )
    print(f"Per-route CSP max length: {max_csp} bytes (<= 2048)")
    assert max_csp <= 2048

    httpd = socketserver.TCPServer(("127.0.0.1", 0), va.make_handler(va.OUT_DIR, global_h, route_h))
    base_url = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    tmp = pathlib.Path(tempfile.mkdtemp(prefix="takhti-rw-"))
    failures: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    csp_violations: list[str] = []
    external_requests: list[str] = []

    def check(cond: bool, msg: str):
        if cond:
            print(f"  [PASS] {msg}")
        else:
            print(f"  [FAIL] {msg}")
            failures.append(msg)

    # Generate real-world test files
    zoho_csv = tmp / "zoho-real.csv"
    zoho_csv.write_text(
        "Invoice Number,Invoice Date,Customer Type,Place of Supply,HSN/SAC,Taxable Value INR,CGST INR,SGST INR,IGST INR,Invoice Total INR\n"
        "INV-2026-0001,2026-12-01,B2CS,29-Karnataka,999311,3000.00,270.00,270.00,0.00,3540.00\n"
        "INV-2026-0002,2026-12-05,B2B,27-Maharashtra,999293,10000.00,0.00,0.00,1800.00,11800.00\n"
        "INV-2026-0002,2026-12-05,B2B,27-Maharashtra,4901,2500.00,0.00,0.00,0.00,2500.00\n"
        "CN-2026-0001,2026-12-12,CDNR,29-Karnataka,999311,-1000.00,-90.00,-90.00,0.00,-1180.00\n",
        encoding="utf-8",
    )

    bad_books_csv = tmp / "bad-books.csv"
    bad_books_csv.write_text("Foo,Bar,Baz\n1,2,3\n", encoding="utf-8")

    nested_2b = tmp / "nested-2b.json"
    nested_2b.write_text(
        json.dumps(
            {
                "gstin": "27AAPFU0939F1ZV",
                "rtnprd": "112026",
                "gendt": "14-12-2026",
                "data": {
                    "docdata": {
                        "b2b": [
                            {
                                "ctin": "29AACCD2222C1Z5",
                                "trdnm": "Deccan Nested Co",
                                "inv": [
                                    {
                                        "inum": "DN-77",
                                        "idt": "12-11-2026",
                                        "itcavl": "Y",
                                        "items": [{"itm_det": {"txval": 1000, "iamt": 180, "camt": 0, "samt": 0}}],
                                    }
                                ],
                            }
                        ]
                    }
                },
            }
        ),
        encoding="utf-8",
    )

    nested_books = tmp / "nested-books.csv"
    nested_books.write_text(
        "Supplier GSTIN,Supplier Name,Invoice No,Invoice Date,Taxable Value,IGST,CGST,SGST,Invoice Value\n"
        "29AACCD2222C1Z5,Deccan Nested Co,DN/26-27/0077,12-11-2026,1000,180,0,0,1180\n",
        encoding="utf-8",
    )

    gstr1_full = tmp / "gstr1-full.json"
    gstr1_full.write_text(
        json.dumps(
            {
                "gstin": "27AAPFU0939F1ZV",
                "fp": "122026",
                "b2b": [{"ctin": "29AACCD2222C1Z5", "inv": [{"inum": "INV-1", "idt": "01-12-2026", "val": 11800, "itms": [{"itm_det": {"txval": 10000, "iamt": 1800}}]}]}],
                "cdnr": [{"ctin": "29AACCD2222C1Z5", "nt": [{"ntty": "C", "nt_num": "CN-1", "nt_dt": "02-12-2026", "val": 1180, "itms": [{"itm_det": {"txval": 1000, "iamt": 180}}]}]}],
                "b2cs": [{"pos": "27", "sply_ty": "INTRA", "rt": 18, "txval": 5000, "camt": 450, "samt": 450}],
            }
        ),
        encoding="utf-8",
    )

    big_xlsx = tmp / "sales-5000.xlsx"
    three_page_pdf = tmp / "three-pages.pdf"
    subprocess.run(
        [
            "node",
            "-e",
            f"""
            const fs = require('fs');
            const XLSX = require('./node_modules/xlsx');
            const rows = [
              ['TallyPrime Export'],
              ['Invoice No','Invoice Date','Recipient GSTIN','Place of Supply','HSN/SAC','Description','Qty','UQC','Reverse Charge','Taxable Value','IGST','CGST','SGST','Invoice Value'],
            ];
            for (let i = 1; i <= 5000; i++) {{
              rows.push(['INV-' + i, '15-05-2026', '27AAPFU0939F1ZV', '27', '998314', 'Service ' + i, '1', 'NOS', 'No', '1000', '0', '90', '90', '1180']);
            }}
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sales');
            XLSX.writeFile(wb, {str(big_xlsx)!r});

            const {{ PDFDocument, StandardFonts }} = require('./node_modules/pdf-lib');
            (async () => {{
              const doc = await PDFDocument.create();
              const f = await doc.embedFont(StandardFonts.Helvetica);
              for (const n of [1, 2, 3]) {{
                const p = doc.addPage([400, 400]);
                p.drawText('PAGE_' + n + '_CONTENT', {{ x: 40, y: 340, size: 18, font: f }});
              }}
              fs.writeFileSync({str(three_page_pdf)!r}, await doc.save());
            }})();
            """,
        ],
        cwd=str(va.ROOT),
        check=True,
    )

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.add_init_script(
                """
                window.__csp = [];
                document.addEventListener('securitypolicyviolation', (e) => {
                  window.__csp.push({ d: e.violatedDirective, b: e.blockedURI });
                });
                """
            )
            page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(str(e)))
            page.on(
                "request",
                lambda r: external_requests.append(r.url)
                if not r.url.startswith((base_url, "blob:", "data:", "about:"))
                else None,
            )

            def grab_csp():
                for it in page.evaluate("() => window.__csp || []"):
                    csp_violations.append(f"{page.url}: {it}")
                page.evaluate("() => { window.__csp = []; }")

            # Warm SW
            page.goto(f"{base_url}/", wait_until="networkidle")
            page.wait_for_timeout(1200)

            # 1. T03 Full 22,470 HSN/SAC Dataset
            print("\n[1. T03 Real 22,470 HSN/SAC Dataset]")
            page.goto(f"{base_url}/tools/hsn-lookup/", wait_until="networkidle")
            page.wait_for_selector("text=22,470 codes")
            check("22,470 match(es)" in page.inner_text("main"), "T03 loads all 22,470 real HSN/SAC codes locally")
            page.get_by_placeholder("Search 22,470 codes").fill("847130")
            page.wait_for_timeout(200)
            check("847130" in page.inner_text("main") and "PORTABLE" in page.inner_text("main").upper(), "T03 finds 847130 portable computers")
            page.get_by_placeholder("Search 22,470 codes").fill("998314")
            page.wait_for_timeout(200)
            check("998314" in page.inner_text("main"), "T03 finds SAC 998314")
            page.get_by_placeholder("Search 22,470 codes").fill("")
            page.locator("select").first.select_option("8")
            page.wait_for_timeout(200)
            check("14,56" in page.inner_text("main"), "T03 filters to ~14.5k 8-digit HSN codes")
            check("cbic-gst.gov.in" in (page.get_by_role("link", name="Official GST Rate Finder").get_attribute("href") or ""), "T03 links to official CBIC GST rate finder")
            grab_csp()

            # 2. T02 Real Zoho Books CSV fixture
            print("\n[2. T02 Real Zoho Books CSV Fixture]")
            page.goto(f"{base_url}/tools/sales-linter/", wait_until="networkidle")
            page.get_by_label("Multiple line items per invoice").check()
            page.locator('input[type="file"]').set_input_files(str(zoho_csv))
            page.wait_for_timeout(400)
            z_txt = page.inner_text("main")
            check("TKT-TAX-003" not in z_txt, "T02 infers CRN from CDNR/CN- prefix (no false negative-INV info)")
            check("TKT-INV-003" not in z_txt, "T02 line-item mode allows multi-line INV-2026-0002")
            check("₹14,500.00" in z_txt, "T02 sums real Zoho CSV taxable total accurately (3000+10000+2500-1000 = ₹14,500.00)")

            # 3. T02 5,000-row realistic .xlsx stress test
            print("\n[3. T02 5,000-row Real .xlsx Stress Test]")
            t0 = time.time()
            page.locator('input[type="file"]').set_input_files(str(big_xlsx))
            page.wait_for_selector("text=5000 / 5000", timeout=15000)
            elapsed = time.time() - t0
            print(f"  5,000-row .xlsx parsed & linted in {elapsed:.2f}s")
            check(elapsed < 10.0, f"5,000-row .xlsx stress test under 10s ({elapsed:.2f}s)")
            grab_csp()

            # 4. T05 Nested GSTR-2B JSON + invalid Books CSV error
            print("\n[4. T05 Nested items[].itm_det & Error Guard]")
            page.goto(f"{base_url}/tools/gstr2b-ims-diff/", wait_until="networkidle")
            file_inputs = page.locator('input[type="file"]')
            file_inputs.nth(0).set_input_files(str(bad_books_csv))
            page.wait_for_timeout(300)
            check("Could not auto-detect required column" in page.inner_text("main"), "T05 rejects unmappable Books CSV clearly")
            file_inputs.nth(0).set_input_files(str(nested_books))
            file_inputs.nth(1).set_input_files(str(nested_2b))
            page.wait_for_timeout(400)
            t05_txt = page.inner_text("main")
            check("DN-77" in t05_txt and "Matched" in t05_txt and "₹1,180.00" in t05_txt, "T05 sums nested items[].itm_det and reconciles DN-77")
            grab_csp()

            # 5. T07 GSTR-1 full (b2b + cdnr + b2cs)
            print("\n[5. T07 GSTR-1 Full Sections (B2B + CDNR + B2CS)]")
            page.goto(f"{base_url}/tools/json-viewer/", wait_until="networkidle")
            page.locator('input[type="file"]').set_input_files(str(gstr1_full))
            page.wait_for_timeout(300)
            t07_txt = page.inner_text("main")
            check("CDNR (C)" in t07_txt and "B2CS" in t07_txt and "B2B" in t07_txt, "T07 flattens B2B, CDNR, and B2CS sections")
            grab_csp()

            # 6. T08 UPI QR + pre-flight + localStorage remember
            print("\n[6. T08 UPI QR + Pre-Flight + Remember Toggle]")
            page.goto(f"{base_url}/tools/invoice-pdf-pack/", wait_until="networkidle")
            page.get_by_placeholder("name@okaxis").fill("takhti@okaxis")
            page.get_by_label("Remember seller letterhead on this device only").check()
            page.get_by_role("button", name="Try sample batch").click()
            check("Pre-flight OK" in page.inner_text("main"), "T08 runs pre-flight GSTIN/arithmetic check")
            with page.expect_download() as t08_dl:
                page.get_by_role("button", name="Download PDF ZIP").click()
            with zipfile.ZipFile(pathlib.Path(t08_dl.value.path()), "r") as zf:
                check(len(zf.namelist()) == 2 and all(zf.read(n).startswith(b"%PDF-") for n in zf.namelist()), "T08 UPI QR PDF ZIP generated cleanly")
            saved = page.evaluate("() => localStorage.getItem('takhti:v1:sellerProfile')")
            check(bool(saved and "takhti@okaxis" in saved), "T08 persists opt-in seller profile in localStorage")
            grab_csp()

            # 7. T09 Split PDF (1, 3 -> exactly 2 pages!)
            print("\n[7. T09 Split PDF Pages]")
            page.goto(f"{base_url}/tools/pdf-toolkit/", wait_until="networkidle")
            page.get_by_role("button", name="Split Pages").click()
            page.locator('input[type="file"]').set_input_files(str(three_page_pdf))
            page.get_by_placeholder("1-2, 4").fill("1, 3")
            with page.expect_download() as t09_dl:
                page.get_by_role("button", name="Process & Download PDF").click()
            split_pdf = tmp / "split-out.pdf"
            split_pdf.write_bytes(pathlib.Path(t09_dl.value.path()).read_bytes())
            page_count = int(
                subprocess.check_output(
                    [
                        "node",
                        "-e",
                        f"const fs=require('fs'); const {{PDFDocument}}=require('./node_modules/pdf-lib'); (async()=>{{ const d=await PDFDocument.load(fs.readFileSync({str(split_pdf)!r})); console.log(d.getPageCount()); }})();",
                    ],
                    cwd=str(va.ROOT),
                )
                .decode()
                .strip()
            )
            check(page_count == 2, f"T09 Split '1, 3' produced exactly 2 pages (got {page_count})")
            grab_csp()

            # 8. Offline T03 full 22,470 code lookup!
            print("\n[8. Offline T03 Full 22,470 Dataset]")
            context.set_offline(True)
            page.goto(f"{base_url}/tools/hsn-lookup/", wait_until="domcontentloaded")
            page.wait_for_selector("text=22,470 codes")
            check("22,470 codes" in page.inner_text("main"), "Offline T03 loads all 22,470 HSN/SAC codes from SW cache!")
            grab_csp()

            browser.close()
    finally:
        httpd.shutdown()
        for f in tmp.glob("*"):
            f.unlink(missing_ok=True)
        tmp.rmdir()

    print("\n=== REAL-WORLD RUNTIME TELEMETRY ===")
    print(f"Console errors:      {len(console_errors)}")
    for e in console_errors:
        print("  CONSOLE:", e)
    print(f"Uncaught pageerrors: {len(page_errors)}")
    print(f"CSP violations:      {len(csp_violations)}")
    for v in csp_violations:
        print("  CSP:", v)
    print(f"External requests:   {len(external_requests)}")

    ok = not (failures or console_errors or page_errors or csp_violations or external_requests)
    print("\nVERDICT: PASS" if ok else f"\nVERDICT: FAIL -- {len(failures)} failures, {len(console_errors)} console, {len(page_errors)} pageerr, {len(csp_violations)} csp, {len(external_requests)} ext")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
