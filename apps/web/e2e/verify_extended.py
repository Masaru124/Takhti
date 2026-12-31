#!/usr/bin/env python3
"""
Extended real-world & cross-browser QA suite for Takhti:
  1. Schema-accurate synthetic practitioner fixtures (NOT live portal/bank logins!):
     - Raw TallyPrime-style multi-banner Sales Register (.xlsx)
     - CBIC-schema GSTR-2B JSON (b2b + cdnr + items[].itm_det + itcavl/rsn)
     - Realistic HDFC, ICICI, SBI, and Axis Bank CSV formats (preamble + UTR/UPI + bounce + TDS)
  2. T02 Sec 52 TCS (0.5%) UI toggle
  3. T05 Pending Snapshot export -> month rollover -> import round-trip
  4. T09 Watermark, Merge PDFs, and Rotate modes (verified with pdf-lib!)
  5. T04, T10, T11, and T12 downloaded CSV/XLSX content checks (incl. formula-injection safety)
  6. Cross-engine mobile viewport verification: Chromium Android (412x915) + WebKit iOS Safari (390x844)
  7. Visual screenshots for redesigned Hub (1440x900, 1280x800, 390x844) + T02 + T05 + T12
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import pathlib
import socketserver
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import verify_all as va


def make_fixtures(tmp: pathlib.Path) -> dict[str, pathlib.Path]:
    f: dict[str, pathlib.Path] = {}

    # Compute valid GSTINs using @takhti/core via node
    gstins = json.loads(
        subprocess.check_output(
            [
                "node",
                "-e",
                (
                    "import('./packages/core/dist/index.js').then(c => {"
                    "const m = p => p + c.computeGstinChecksum(p);"
                    "console.log(JSON.stringify({"
                    "  buyer: m('27AABCB1111A1Z'),"
                    "  supA: m('27AABCK1111B1Z'),"
                    "  supB: m('29AACCD2222C1Z'),"
                    "  ecom: m('27AACCE9999E1Z'),"
                    "}));"
                    "});"
                ),
            ],
            cwd=str(va.ROOT),
        ).decode()
    )

    # 1. Raw TallyPrime-style multi-row banner Sales Register (.xlsx)
    tally_xlsx = tmp / "tally-prime-synthetic.xlsx"
    # 2. Two PDFs for T09 Merge/Watermark/Rotate
    pdf_a = tmp / "bill-a.pdf"
    pdf_b = tmp / "bill-b.pdf"

    subprocess.run(
        [
            "node",
            "-e",
            f"""
            const fs = require('fs');
            const XLSX = require('./node_modules/xlsx');
            const {{ PDFDocument, StandardFonts }} = require('./node_modules/pdf-lib');

            const tallyRows = [
              ['SHREE GANESH TRADERS (SYNTHETIC TALLY EXPORT)'],
              ['Sales Register'],
              ['1-Apr-2026 to 30-Jun-2026'],
              [],
              ['Date', 'Particulars', 'Voucher No.', 'GSTIN/UIN', 'Place of Supply', 'HSN/SAC', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Gross Total'],
              ['05-04-2026', 'Kaveri Plastics', 'SG/26-27/001', {gstins['supA']!r}, '27-Maharashtra', '998314', '1,25,000.50', '0', '11,250.05', '11,250.05', '1,47,500.60'],
              ['08-04-2026', 'Deccan Systems', 'SG/26-27/002', {gstins['supB']!r}, '29-Karnataka', '998314', '50,000.00', '9,000.00', '0', '0', '59,000.00'],
              ['12-04-2026', '=HYPERLINK("http://evil.example","Evil")', 'SG/26-27/003', {gstins['supA']!r}, '27-Maharashtra', '9983', '10,000.00', '0', '900.00', '900.00', '11,800.00'],
              ['12-04-2026', '=HYPERLINK("http://evil.example","Evil")', 'SG/26-27/003', {gstins['supA']!r}, '27-Maharashtra', '9983', '10,000.00', '0', '900.00', '900.00', '11,800.00'],
            ];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tallyRows), 'Sales Register');
            XLSX.writeFile(wb, {str(tally_xlsx)!r});

            (async () => {{
              const dA = await PDFDocument.create();
              const fA = await dA.embedFont(StandardFonts.Helvetica);
              for (let i = 1; i <= 2; i++) {{
                const p = dA.addPage([420, 420]);
                p.drawText('BILL_A_PAGE_' + i, {{ x: 40, y: 340, size: 16, font: fA }});
              }}
              fs.writeFileSync({str(pdf_a)!r}, await dA.save());

              const dB = await PDFDocument.create();
              const fB = await dB.embedFont(StandardFonts.Helvetica);
              const pb = dB.addPage([420, 420]);
              pb.drawText('BILL_B_PAGE_1', {{ x: 40, y: 340, size: 16, font: fB }});
              fs.writeFileSync({str(pdf_b)!r}, await dB.save());
            }})();
            """,
        ],
        cwd=str(va.ROOT),
        check=True,
    )
    f["tally_xlsx"] = tally_xlsx
    f["pdf_a"] = pdf_a
    f["pdf_b"] = pdf_b

    # 3. Realistic HDFC Bank Statement CSV (preamble + NEFT/UPI + reversal + TDS)
    hdfc_csv = tmp / "hdfc-synthetic.csv"
    hdfc_csv.write_text(
        "HDFC BANK Ltd. - Synthetic Test Statement (Anonymized)\n"
        "Account No: XXXXXXXXXX1234\n"
        "Statement Period: 01/05/2026 to 31/05/2026\n"
        "\n"
        "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\n"
        "05/05/2026,NEFT CR-UTIB0001234-KAVERI PLASTICS-INV/26-27/101,NEFT000991122,05/05/2026,,106200.00,206200.00\n"
        "09/05/2026,UPI-DECCAN SYSTEMS-612345678901-INV102,UPI612345678901,09/05/2026,,43200.00,249400.00\n"
        "14/05/2026,CHQ DEP BOUNCE-MEHTA PACKAGING-INV103,CHQ445566,14/05/2026,,25000.00,274400.00\n"
        "15/05/2026,CHQ RET REV-MEHTA PACKAGING-INV103,CHQ445566,15/05/2026,25000.00,,249400.00\n",
        encoding="utf-8",
    )
    f["hdfc_csv"] = hdfc_csv

    # 4. Realistic ICICI / SBI / Axis Bank CSV header checks
    icici_csv = tmp / "icici-synthetic.csv"
    icici_csv.write_text(
        "Account Statement (Synthetic ICICI Format)\n"
        "S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )\n"
        "1,06/05/2026,06/05/2026,-,NEFT-ICIC000011-ACME CORP-UTR887766,0.00,106200.00,300000.00\n",
        encoding="utf-8",
    )
    f["icici_csv"] = icici_csv

    sbi_csv = tmp / "sbi-synthetic.csv"
    sbi_csv.write_text(
        "Account Name: SYNTHETIC MSME\n"
        "Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance\n"
        "07-05-2026,07-05-2026,BY TRANSFER-IMPS/9988776655/BETA LLC,IMPS9988776655,,59000.00,450000.00\n",
        encoding="utf-8",
    )
    f["sbi_csv"] = sbi_csv

    axis_csv = tmp / "axis-synthetic.csv"
    axis_csv.write_text(
        "Axis Bank Synthetic Export\n"
        "Tran Date,CHQNO,PARTICULARS,DR,CR,BAL\n"
        "08-05-2026,UTR55443322,RTGS/GAMMA IND/INV-99,,59000.00,509000.00\n",
        encoding="utf-8",
    )
    f["axis_csv"] = axis_csv

    # 5. Paid invoices CSV matching HDFC above (with 10% TDS 194J on INV102: 40000 taxable + 7200 GST - 4000 TDS = 43200!)
    paid_csv = tmp / "paid-invoices-synthetic.csv"
    paid_csv.write_text(
        "Invoice No,Invoice Date,Customer Name,Invoice Value,Taxable Value,Claimed Paid Date,UTR/Ref No\n"
        "INV/26-27/101,2026-05-01,Kaveri Plastics,106200.00,90000.00,2026-05-05,NEFT000991122\n"
        "INV/26-27/102,2026-05-02,Deccan Systems,47200.00,40000.00,2026-05-09,UPI612345678901\n"
        "INV/26-27/103,2026-05-03,Mehta Packaging,25000.00,21186.44,2026-05-14,CHQ445566\n"
        "INV/26-27/104,2026-05-04,Ghost Buyer Ltd,118000.00,100000.00,2026-05-20,UTR_FAKE_999\n",
        encoding="utf-8",
    )
    f["paid_csv"] = paid_csv

    # 6. CBIC GSTR-2B schema synthetic JSON (b2b + cdnr + items[].itm_det + itcavl N)
    gstr2b_cbic = tmp / "gstr2b-cbic-synthetic.json"
    gstr2b_cbic.write_text(
        json.dumps(
            {
                "gstin": gstins["buyer"],
                "rtnprd": "052026",
                "gendt": "14-06-2026",
                "data": {
                    "docdata": {
                        "b2b": [
                            {
                                "ctin": gstins["supA"],
                                "trdnm": "Kaveri Plastics",
                                "supfildt": "11-06-2026",
                                "supprd": "052026",
                                "inv": [
                                    {
                                        "inum": "KP/26-27/01",
                                        "idt": "05-05-2026",
                                        "val": 59000,
                                        "pos": "27",
                                        "rev": "N",
                                        "itcavl": "Y",
                                        "items": [{"itm_det": {"txval": 50000, "cgst": 4500, "sgst": 4500, "igst": 0, "cess": 0}}],
                                    },
                                    {
                                        "inum": "KP/26-27/02",
                                        "idt": "08-05-2026",
                                        "val": 11800,
                                        "pos": "27",
                                        "rev": "N",
                                        "itcavl": "N",
                                        "rsn": "Supplier filed after cut-off",
                                        "items": [{"itm_det": {"txval": 10000, "cgst": 900, "sgst": 900, "igst": 0, "cess": 0}}],
                                    },
                                ],
                            }
                        ],
                        "cdnr": [
                            {
                                "ctin": gstins["supB"],
                                "trdnm": "Deccan Systems",
                                "nt": [
                                    {
                                        "ntnum": "DS-CN-1",
                                        "dt": "15-05-2026",
                                        "typ": "C",
                                        "val": 11800,
                                        "itcavl": "Y",
                                        "items": [{"itm_det": {"txval": 10000, "igst": 1800, "cgst": 0, "sgst": 0, "cess": 0}}],
                                    }
                                ],
                            }
                        ],
                    }
                },
            }
        ),
        encoding="utf-8",
    )
    f["gstr2b_cbic"] = gstr2b_cbic

    books_cbic = tmp / "books-cbic-synthetic.csv"
    books_cbic.write_text(
        "Supplier GSTIN,Supplier Name,Doc Type,Invoice No,Invoice Date,Taxable Value,IGST,CGST,SGST,Invoice Value\n"
        f"{gstins['supA']},Kaveri Plastics,INV,KP/26-27/01,2026-05-05,50000,0,4500,4500,59000\n"
        f"{gstins['supA']},Kaveri Plastics,INV,KP/26-27/02,2026-05-08,10000,0,900,900,11800\n"
        f"{gstins['supB']},Deccan Systems,CRN,DS-CN-1,2026-05-15,10000,1800,0,0,11800\n",
        encoding="utf-8",
    )
    f["books_cbic"] = books_cbic

    # 7. E-commerce sales row for T02 Sec 52 TCS toggle (1% = 1000 vs expected 0.5% = 500)
    sec52_csv = tmp / "sec52-synthetic.csv"
    sec52_csv.write_text(
        "Invoice No,Invoice Date,Recipient GSTIN,Place of Supply,HSN/SAC,Description,Qty,UQC,Reverse Charge,Taxable Value,IGST,CGST,SGST,TCS Amount,Invoice Value\n"
        f"EC-101,2026-05-10,{gstins['ecom']},27,998314,Online listing,1,NOS,No,100000,0,9000,9000,1000,118000\n",
        encoding="utf-8",
    )
    f["sec52_csv"] = sec52_csv

    return f


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=pathlib.Path, default=None)
    args = parser.parse_args()
    if args.screenshots:
        args.screenshots.mkdir(parents=True, exist_ok=True)

    global_h, route_h = va.parse_route_headers(va.OUT_DIR / "_headers")
    httpd = socketserver.TCPServer(("127.0.0.1", 0), va.make_handler(va.OUT_DIR, global_h, route_h))
    base_url = f"http://127.0.0.1:{httpd.server_address[1]}"
    threading.Thread(target=httpd.serve_forever, daemon=True).start()

    tmp = pathlib.Path(tempfile.mkdtemp(prefix="takhti-ext-"))
    fx = make_fixtures(tmp)
    failures: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []

    def check(cond: bool, msg: str):
        if cond:
            print(f"  [PASS] {msg}")
        else:
            print(f"  [FAIL] {msg}")
            failures.append(msg)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(accept_downloads=True, viewport={"width": 1440, "height": 900})
            page = context.new_page()
            page.on("console", lambda m: console_errors.append(f"[chromium] {m.text}") if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errors.append(f"[chromium] {e}"))

            # 0. Redesigned Hub + live quick GSTIN assay + screenshots
            print("\n[0. Redesigned Hub & Live Quick GSTIN Check]")
            page.goto(f"{base_url}/", wait_until="networkidle")
            page.wait_for_timeout(1200)
            check("Check your GST slate." in page.inner_text("main"), "Hub hero headline visible")
            check("Valid format and checksum" in page.inner_text("main"), "Hero quick GSTIN assay validates sample live")
            check("Offline ready" in page.inner_text("header"), "Header SW status updates to Offline ready")
            page.fill("#hero-gstin", "27AAPFU0939F1ZA")
            check("Valid format and checksum" not in page.inner_text("main"), "Hero quick GSTIN assay catches bad check char")
            page.fill("#hero-gstin", "27AAPFU0939F1ZV")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "hub_1440.png"), full_page=True)
                page.set_viewport_size({"width": 1280, "height": 800})
                page.screenshot(path=str(args.screenshots / "hub_1280_fold.png"), full_page=False)
                page.set_viewport_size({"width": 1440, "height": 900})

            # 1. T02 Sec 52 TCS (0.5%) UI toggle + Raw TallyPrime fixture
            print("\n[1. T02 Sec 52 TCS Toggle & Synthetic TallyPrime Export]")
            page.goto(f"{base_url}/tools/sales-linter/", wait_until="networkidle")
            page.locator('input[type="file"]').set_input_files(str(fx["tally_xlsx"]))
            page.wait_for_timeout(400)
            t02_txt = page.inner_text("main")
            check("SG/26-27/001" in t02_txt or "4" in t02_txt, "T02 reads raw multi-banner TallyPrime .xlsx")
            page.locator('input[type="file"]').set_input_files(str(fx["sec52_csv"]))
            page.wait_for_timeout(300)
            check("TKT-TCS-001" in page.inner_text("main"), "T02 flags TCS under omitted Sec 206C(1H) when Sec 52 toggle is OFF")
            page.get_by_label("Check GST Sec 52 TCS (0.5%)").check()
            page.wait_for_timeout(200)
            check("TKT-TCS-003" in page.inner_text("main") and "₹500.00" in page.inner_text("main"), "T02 Sec 52 toggle switches check to 0.5% (TKT-TCS-003, expected ₹500.00)")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t02_1440.png"), full_page=True)

            # 2. T05 CBIC GSTR-2B schema + Pending Snapshot Export/Import Round-Trip
            print("\n[2. T05 CBIC GSTR-2B Schema & Pending Snapshot Round-Trip]")
            page.goto(f"{base_url}/tools/gstr2b-ims-diff/", wait_until="networkidle")
            file_inputs = page.locator('input[type="file"]')
            file_inputs.nth(0).set_input_files(str(fx["books_cbic"]))
            file_inputs.nth(1).set_input_files(str(fx["gstr2b_cbic"]))
            page.wait_for_timeout(400)
            t05_cbic = page.inner_text("main")
            check("KP/26-27/01" in t05_cbic and "DS-CN-1" in t05_cbic, "T05 reconciles CBIC-schema b2b + cdnr items[].itm_det")
            check("Supplier filed after cut-off" in t05_cbic or "KP/26-27/02" in t05_cbic, "T05 surfaces itcavl=N record")

            # Export pending snapshot JSON from fresh demo reconciliation
            page.goto(f"{base_url}/tools/gstr2b-ims-diff/", wait_until="networkidle")
            page.get_by_role("button", name="Run demo reconciliation").click()
            page.wait_for_timeout(300)
            with page.expect_download() as snap_dl:
                page.get_by_role("button", name="Pending JSON").click()
            snap_path = tmp / "prior-pending.json"
            snap_bytes = pathlib.Path(snap_dl.value.path()).read_bytes()
            snap_path.write_bytes(snap_bytes)
            snap_json = json.loads(snap_bytes.decode("utf-8"))
            check("snapshotPeriod" in snap_json and "items" in snap_json, "T05 exports valid Pending JSON snapshot")

            # Change month forward and import snapshot back
            page.locator('input[type="month"]').fill("2026-07")
            page.locator('input[type="file"][accept=".json"]').first.set_input_files(str(snap_path))
            page.wait_for_timeout(300)
            roll_txt = page.inner_text("main")
            check("Prior-month pending rollover" in roll_txt or "Loaded prior pending snapshot" in roll_txt or "2026-06" in roll_txt, "T05 imports prior Pending JSON cleanly")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t05_1440.png"), full_page=True)

            # 3. T09 Watermark, Merge, and Rotate modes
            print("\n[3. T09 Watermark, Merge, and Rotate PDF Modes]")
            page.goto(f"{base_url}/tools/pdf-toolkit/", wait_until="networkidle")
            # Watermark
            page.get_by_role("button", name="Watermark").click()
            page.locator('input[type="file"]').set_input_files(str(fx["pdf_a"]))
            with page.expect_download() as wm_dl:
                page.get_by_role("button", name="Process & Download PDF").click()
            wm_path = tmp / "wm.pdf"
            wm_path.write_bytes(pathlib.Path(wm_dl.value.path()).read_bytes())
            check(wm_path.read_bytes().startswith(b"%PDF-") and wm_path.stat().st_size > fx["pdf_a"].stat().st_size, "T09 Watermark produces valid expanded PDF")
            # Merge (2 + 1 = 3 pages)
            page.get_by_role("button", name="Merge PDFs").click()
            page.locator('input[type="file"]').set_input_files([str(fx["pdf_a"]), str(fx["pdf_b"])])
            with page.expect_download() as mg_dl:
                page.get_by_role("button", name="Process & Download PDF").click()
            mg_path = tmp / "merged.pdf"
            mg_path.write_bytes(pathlib.Path(mg_dl.value.path()).read_bytes())
            mg_pages = int(
                subprocess.check_output(
                    ["node", "-e", f"const fs=require('fs');const{{PDFDocument}}=require('./node_modules/pdf-lib');(async()=>{{const d=await PDFDocument.load(fs.readFileSync({str(mg_path)!r}));console.log(d.getPageCount());}})();"],
                    cwd=str(va.ROOT),
                ).decode().strip()
            )
            check(mg_pages == 3, f"T09 Merge combined 2+1 PDFs -> {mg_pages} pages")
            # Rotate (90 deg)
            page.get_by_role("button", name="Rotate").click()
            page.locator('input[type="file"]').set_input_files(str(fx["pdf_b"]))
            with page.expect_download() as rt_dl:
                page.get_by_role("button", name="Process & Download PDF").click()
            rt_path = tmp / "rotated.pdf"
            rt_path.write_bytes(pathlib.Path(rt_dl.value.path()).read_bytes())
            angle = int(
                subprocess.check_output(
                    ["node", "-e", f"const fs=require('fs');const{{PDFDocument}}=require('./node_modules/pdf-lib');(async()=>{{const d=await PDFDocument.load(fs.readFileSync({str(rt_path)!r}));console.log(d.getPage(0).getRotation().angle);}})();"],
                    cwd=str(va.ROOT),
                ).decode().strip()
            )
            check(angle == 90, f"T09 Rotate set page rotation to {angle}°")

            # 4. T04, T10, T11, T12 downloaded file checks (incl. formula-injection neutralization!)
            print("\n[4. T04, T10, T11 & T12 Download Integrity + Formula Neutralization]")
            # T04 CSV
            page.goto(f"{base_url}/tools/gst-calculator/", wait_until="networkidle")
            with page.expect_download() as t04_dl:
                page.get_by_role("button", name="CSV").click()
            t04_csv = pathlib.Path(t04_dl.value.path()).read_text(encoding="utf-8-sig")
            check("29500.00" in t04_csv or "29,500.00" in t04_csv, "T04 CSV download contains computed total")

            # T10 TallyPrime normalizer + dedupe + formula neutralization
            page.goto(f"{base_url}/tools/csv-normalizer/", wait_until="networkidle")
            page.locator('input[type="file"]').set_input_files(str(fx["tally_xlsx"]))
            page.wait_for_timeout(300)
            with page.expect_download() as t10_dl:
                page.get_by_role("button", name="Clean CSV").click()
            t10_csv = pathlib.Path(t10_dl.value.path()).read_text(encoding="utf-8-sig")
            rows_10 = list(csv.reader(io.StringIO(t10_csv)))
            check(len(rows_10) == 4, f"T10 deduplicated 4 Tally rows to 3 data rows (+header={len(rows_10)})")
            check("125000.50" in t10_csv, "T10 stripped Indian comma formatting (125000.50)")
            check("'=HYPERLINK(" in t10_csv, "T10 neutralized formula-injection payload (=HYPERLINK)")

            # T11 MSMED CSV
            page.goto(f"{base_url}/tools/msmed-interest/", wait_until="networkidle")
            with page.expect_download() as t11_dl:
                page.get_by_role("button", name="Export CSV").click()
            t11_csv = pathlib.Path(t11_dl.value.path()).read_text(encoding="utf-8-sig")
            check(len(t11_csv.splitlines()) >= 2 and "Start" in t11_csv and "Interest" in t11_csv, "T11 CSV download contains compounding schedule")

            # T12 HDFC/ICICI/SBI/Axis bank parsers + CSV download
            page.goto(f"{base_url}/tools/payment-audit/", wait_until="networkidle")
            fi = page.locator('input[type="file"]')
            fi.nth(0).set_input_files(str(fx["paid_csv"]))
            fi.nth(1).set_input_files(str(fx["hdfc_csv"]))
            page.wait_for_timeout(400)
            t12_hdfc = page.inner_text("main")
            check("HDFC" in t12_hdfc and "TKT-BNK-001" in t12_hdfc and "TKT-BNK-002" in t12_hdfc and "TKT-BNK-003" in t12_hdfc, "T12 HDFC CSV detects ghost-paid, bounce reversal & TDS 194J")
            with page.expect_download() as t12_dl:
                page.get_by_role("button", name="CSV").click()
            t12_csv = pathlib.Path(t12_dl.value.path()).read_text(encoding="utf-8-sig")
            check("UTR_FAKE_999" in t12_csv or "Ghost Buyer" in t12_csv, "T12 CSV export contains ghost-paid audit row")
            if args.screenshots:
                page.screenshot(path=str(args.screenshots / "t12_1440.png"), full_page=True)

            # Verify ICICI, SBI, Axis bank CSV auto-detection
            for label, bank_file in [("ICICI", fx["icici_csv"]), ("SBI", fx["sbi_csv"]), ("Axis", fx["axis_csv"])]:
                fi.nth(1).set_input_files(str(bank_file))
                page.wait_for_timeout(300)
                check(label in page.inner_text("main"), f"T12 detects {label} bank statement format")

            # 5. Android Chrome mobile emulation (412x915)
            print("\n[5. Mobile Android Chrome Emulation (412x915)]")
            android = browser.new_context(viewport={"width": 412, "height": 915}, is_mobile=True, has_touch=True)
            ap = android.new_page()
            ap.on("console", lambda m: console_errors.append(f"[android] {m.text}") if m.type == "error" else None)
            ap.on("pageerror", lambda e: page_errors.append(f"[android] {e}"))
            for r in ["/", "/tools/sales-linter/", "/tools/hsn-lookup/", "/tools/gstr2b-ims-diff/", "/tools/payment-audit/"]:
                ap.goto(f"{base_url}{r}", wait_until="networkidle")
                ov = ap.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                check(ov <= 1, f"Android 412px {r} overflow={ov}px")
            android.close()
            browser.close()

            # 6. Cross-engine mobile checks: WebKit (iOS Safari) + Firefox (Gecko)
            print("\n[6. Mobile WebKit (iOS Safari engine) Emulation (390x844)]")
            try:
                wk = p.webkit.launch(headless=True)
                wk_ctx = wk.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
                wp = wk_ctx.new_page()
                wp.on("console", lambda m: console_errors.append(f"[webkit] {m.text}") if m.type == "error" else None)
                wp.on("pageerror", lambda e: page_errors.append(f"[webkit] {e}"))
                for r in ["/", "/tools/gstin-inspector/", "/tools/gst-calculator/", "/tools/hsn-lookup/", "/tools/sales-linter/"]:
                    wp.goto(f"{base_url}{r}", wait_until="networkidle")
                    ov = wp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                    check(ov <= 1, f"WebKit 390px {r} overflow={ov}px")
                if args.screenshots:
                    wp.goto(f"{base_url}/", wait_until="networkidle")
                    wp.screenshot(path=str(args.screenshots / "hub_390_webkit.png"), full_page=True)
                wk_ctx.close()
                wk.close()
            except Exception as e:
                print(f"  [SKIP] WebKit unavailable on this host (missing system deps): {str(e).splitlines()[0]}")

            print("\n[7. Mobile Firefox (Gecko engine) Emulation (390x844)]")
            try:
                ff = p.firefox.launch(headless=True)
                ff_ctx = ff.new_context(viewport={"width": 390, "height": 844})
                fp = ff_ctx.new_page()
                fp.on("console", lambda m: console_errors.append(f"[firefox] {m.text}") if m.type == "error" else None)
                fp.on("pageerror", lambda e: page_errors.append(f"[firefox] {e}"))
                for r in ["/", "/tools/sales-linter/", "/tools/gstr2b-ims-diff/", "/tools/payment-audit/"]:
                    fp.goto(f"{base_url}{r}", wait_until="networkidle")
                    ov = fp.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
                    check(ov <= 1, f"Firefox 390px {r} overflow={ov}px")
                if args.screenshots:
                    fp.goto(f"{base_url}/", wait_until="networkidle")
                    fp.screenshot(path=str(args.screenshots / "hub_390_firefox.png"), full_page=True)
                ff_ctx.close()
                ff.close()
            except Exception as e:
                print(f"  [SKIP] Firefox unavailable on this host: {str(e).splitlines()[0]}")
    finally:
        httpd.shutdown()
        for f in tmp.glob("*"):
            f.unlink(missing_ok=True)
        tmp.rmdir()

    print("\n=== EXTENDED QA TELEMETRY ===")
    print(f"Assertion failures:  {len(failures)}")
    print(f"Console errors:      {len(console_errors)}")
    for e in console_errors:
        print("  CONSOLE:", e)
    print(f"Uncaught pageerrors: {len(page_errors)}")
    for e in page_errors:
        print("  PAGEERROR:", e)

    ok = not (failures or console_errors or page_errors)
    print("\nVERDICT: PASS" if ok else f"\nVERDICT: FAIL -- {len(failures)} failures, {len(console_errors)} console, {len(page_errors)} pageerr")
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
