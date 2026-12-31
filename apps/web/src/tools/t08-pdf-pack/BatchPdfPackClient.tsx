'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  SALES_COLUMN_SPECS,
  autoMapColumns,
  computeGstinChecksum,
  deduplicateFilename,
  detectHeaderRow,
  formatInr,
  inspectGstin,
  paisaToIndianWords,
  parseRupeesToPaisa,
  sanitizeFilename,
} from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { parseSpreadsheetFile } from '@/lib/spreadsheet';

interface PdfInvoiceItem {
  invoiceNumber: string;
  date: string;
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  hsn: string;
  taxablePaisa: number;
  igstPaisa: number;
  cgstPaisa: number;
  sgstPaisa: number;
  totalPaisa: number;
  fileName: string;
}

function mk(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

const SAMPLE_DISPATCH: string[][] = [
  ['Invoice No', 'Invoice Date', 'Customer Name', 'Phone', 'Recipient GSTIN', 'HSN/SAC', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value'],
  ['INV/26-27/001', '10-05-2026', 'Kaveri Plastics', '919820012345', mk('27AABCK1111B1Z'), '998314', '25,000.00', '0', '2,250.00', '2,250.00', '29,500.00'],
  ['../../evil/CON', '11-05-2026', 'Deccan Systems', '919845054321', mk('29AACCD2222C1Z'), '998313', '10,000.00', '1,800.00', '0', '0', '11,800.00'],
];

function rowsToItems(rows: string[][]): PdfInvoiceItem[] {
  const detected = detectHeaderRow(rows);
  const map = autoMapColumns(detected.headers, SALES_COLUMN_SPECS);
  const idx = (k: string) => (map[k] ? detected.headers.indexOf(map[k]!) : -1);
  const phoneIdx = detected.headers.findIndex((h) => /phone|mobile|whatsapp/i.test(h));
  const used = new Set<string>();

  return detected.dataRows.map((cells, i) => {
    const get = (k: string) => {
      const c = idx(k);
      return c >= 0 ? (cells[c] ?? '').trim() : '';
    };
    const inv = get('invoiceNumber') || `INV-${i + 1}`;
    const taxablePaisa = parseRupeesToPaisa(get('taxableValue')).paisa ?? 0;
    const igstPaisa = parseRupeesToPaisa(get('igst')).paisa ?? 0;
    const cgstPaisa = parseRupeesToPaisa(get('cgst')).paisa ?? 0;
    const sgstPaisa = parseRupeesToPaisa(get('sgst')).paisa ?? 0;
    const totalRaw = parseRupeesToPaisa(get('invoiceValue')).paisa;
    const fileName = deduplicateFilename(sanitizeFilename(inv, 'pdf'), used);
    return {
      invoiceNumber: inv,
      date: get('invoiceDate'),
      customerName: get('recipientName') || 'Customer',
      customerPhone: phoneIdx >= 0 ? (cells[phoneIdx] ?? '').replace(/\D/g, '') : '',
      customerGstin: get('recipientGstin'),
      hsn: get('hsnOrSac'),
      taxablePaisa,
      igstPaisa,
      cgstPaisa,
      sgstPaisa,
      totalPaisa: totalRaw ?? taxablePaisa + igstPaisa + cgstPaisa + sgstPaisa,
      fileName,
    };
  });
}

export function BatchPdfPackClient() {
  const [sellerName, setSellerName] = useState('Acme Studio LLP');
  const [sellerGstin, setSellerGstin] = useState('27AAPFU0939F1ZV');
  const [upiId, setUpiId] = useState('');
  const [rememberSeller, setRememberSeller] = useState(false);
  const [items, setItems] = useState<PdfInvoiceItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('takhti:v1:sellerProfile');
      if (saved) {
        const p = JSON.parse(saved) as { name?: string; gstin?: string; upiId?: string };
        if (p.name) setSellerName(p.name);
        if (p.gstin) setSellerGstin(p.gstin);
        if (p.upiId) setUpiId(p.upiId);
        setRememberSeller(true);
      }
    } catch {
      // ignore corrupted localStorage
    }
  }, []);

  useEffect(() => {
    try {
      if (rememberSeller) {
        localStorage.setItem(
          'takhti:v1:sellerProfile',
          JSON.stringify({ name: sellerName, gstin: sellerGstin, upiId }),
        );
      } else {
        localStorage.removeItem('takhti:v1:sellerProfile');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [rememberSeller, sellerName, sellerGstin, upiId]);

  const preflightIssues = useMemo(() => {
    if (!items) return 0;
    let count = 0;
    if (sellerGstin.trim() && !inspectGstin(sellerGstin).isValidChecksum) count++;
    for (const it of items) {
      if (it.customerGstin && !inspectGstin(it.customerGstin).isValidChecksum) count++;
      const sum = it.taxablePaisa + it.igstPaisa + it.cgstPaisa + it.sgstPaisa;
      if (Math.abs(sum - it.totalPaisa) > 100) count++;
    }
    return count;
  }, [items, sellerGstin]);

  const handleFile = async (file: File) => {
    setError(null);
    setStatus(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setItems(rowsToItems(parsed.rows));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse file.');
    }
  };

  const generateZip = async () => {
    if (!items || items.length === 0) return;
    setBusy(true);
    setError(null);
    setStatus('Generating PDFs locally...');
    try {
      const [{ PDFDocument, StandardFonts, rgb }, { zipSync }, QRCode] = await Promise.all([
        import('pdf-lib'),
        import('fflate'),
        import('qrcode'),
      ]);

      const filesMap: Record<string, Uint8Array> = {};

      for (const inv of items) {
        const doc = await PDFDocument.create();
        const page = doc.addPage([595.28, 841.89]); // A4
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const bold = await doc.embedFont(StandardFonts.HelveticaBold);

        let y = 790;
        page.drawText('TAX INVOICE', { x: 48, y, size: 18, font: bold, color: rgb(0.08, 0.1, 0.12) });
        y -= 26;
        page.drawText(sellerName, { x: 48, y, size: 12, font: bold });
        y -= 16;
        page.drawText(`GSTIN: ${sellerGstin}`, { x: 48, y, size: 10, font });
        y -= 28;
        page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rgb(0.85, 0.82, 0.76) });
        y -= 22;

        page.drawText(`Invoice No: ${inv.invoiceNumber}`, { x: 48, y, size: 11, font: bold });
        page.drawText(`Date: ${inv.date || '-'}`, { x: 380, y, size: 10, font });
        y -= 18;
        page.drawText(`Bill To: ${inv.customerName}`, { x: 48, y, size: 10, font });
        y -= 15;
        if (inv.customerGstin) {
          page.drawText(`Recipient GSTIN: ${inv.customerGstin}`, { x: 48, y, size: 10, font });
          y -= 15;
        }
        if (inv.hsn) {
          page.drawText(`HSN/SAC: ${inv.hsn}`, { x: 48, y, size: 10, font });
          y -= 15;
        }

        y -= 18;
        const rows: Array<[string, string]> = [
          ['Taxable Value', `Rs. ${(inv.taxablePaisa / 100).toFixed(2)}`],
          inv.igstPaisa > 0
            ? ['IGST', `Rs. ${(inv.igstPaisa / 100).toFixed(2)}`]
            : ['CGST / SGST', `Rs. ${(inv.cgstPaisa / 100).toFixed(2)} / Rs. ${(inv.sgstPaisa / 100).toFixed(2)}`],
          ['Invoice Total', `Rs. ${(inv.totalPaisa / 100).toFixed(2)}`],
        ];
        for (const [k, v] of rows) {
          page.drawText(k, { x: 48, y, size: 11, font: k === 'Invoice Total' ? bold : font });
          page.drawText(v, { x: 380, y, size: 11, font: k === 'Invoice Total' ? bold : font });
          y -= 20;
        }

        y -= 10;
        page.drawText(paisaToIndianWords(inv.totalPaisa), { x: 48, y, size: 9, font, color: rgb(0.3, 0.34, 0.38) });

        if (upiId.trim()) {
          const uri = `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(sellerName)}&am=${(inv.totalPaisa / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.invoiceNumber)}`;
          const dataUrl = await QRCode.toDataURL(uri, { margin: 1, width: 160 });
          const pngBytes = Uint8Array.from(atob(dataUrl.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
          const pngImg = await doc.embedPng(pngBytes);
          page.drawImage(pngImg, { x: 48, y: y - 130, width: 100, height: 100 });
          page.drawText('Scan to pay via UPI', { x: 48, y: y - 144, size: 8, font });
        }

        page.drawText('Generated locally with Takhti (zero uploads).', {
          x: 48,
          y: 42,
          size: 8,
          font,
          color: rgb(0.45, 0.47, 0.5),
        });

        filesMap[inv.fileName] = await doc.save();
      }

      const zipped = zipSync(filesMap, { level: 6 });
      const blob = new Blob([zipped as unknown as BlobPart], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'takhti-invoices-pack.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Packed ${items.length} sanitized PDF(s) into takhti-invoices-pack.zip.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF generation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-rule bg-surface p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Seller Name</span><input type="text" value={sellerName} onChange={(e) => setSellerName(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 text-xs" /></label>
          <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Seller GSTIN</span><input type="text" value={sellerGstin} onChange={(e) => setSellerGstin(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
          <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Optional UPI ID (embeds QR)</span><input type="text" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@okaxis" className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-ink-secondary">
          <input type="checkbox" checked={rememberSeller} onChange={(e) => setRememberSeller(e.target.checked)} className="h-3.5 w-3.5 accent-ink" />
          Remember seller letterhead on this device only (stored in localStorage)
        </label>
      </div>

      <FileDropzone
        accept=".csv,.xlsx,.xls"
        hint="Drop sales CSV/XLSX to generate local A4 PDFs bundled into a ZIP (plus 1-click wa.me links)."
        busy={busy}
        onFile={handleFile}
        onSample={() => { setItems(rowsToItems(SAMPLE_DISPATCH)); setError(null); setStatus(null); }}
        sampleLabel="Load sample batch (includes traversal filename test)"
      />

      {error && <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">{error}</div>}
      {status && <div className="rounded-lg border border-ok/30 bg-ok/5 px-3 py-2 text-xs text-ok">{status}</div>}

      {items && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-ink-secondary">
                Ready to render <strong className="text-ink">{items.length}</strong> PDF invoice(s)
              </span>
              {preflightIssues > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
                  <AlertTriangle className="h-3 w-3" /> {preflightIssues} pre-flight warning(s)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
                  <CheckCircle2 className="h-3 w-3" /> Pre-flight OK
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void generateZip()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-paper hover:opacity-90 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {busy ? 'Building ZIP...' : 'Download PDF ZIP'}
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase text-ink-secondary">
                <tr>
                  <th className="px-3 py-2">Invoice #</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Safe ZIP Filename</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {items.map((it) => {
                  const waMsg = encodeURIComponent(`Hi ${it.customerName}, sharing Invoice ${it.invoiceNumber} for ${formatInr(it.totalPaisa)} from ${sellerName}.`);
                  const waHref = it.customerPhone ? `https://wa.me/${it.customerPhone}?text=${waMsg}` : `https://wa.me/?text=${waMsg}`;
                  return (
                    <tr key={it.fileName}>
                      <td className="px-3 py-2 font-mono-data">{it.invoiceNumber}</td>
                      <td className="px-3 py-2">{it.customerName}</td>
                      <td className="px-3 py-2 font-mono-data text-ink-secondary">{it.fileName}</td>
                      <td className="px-3 py-2 text-right font-mono-data">{formatInr(it.totalPaisa)}</td>
                      <td className="px-3 py-2 text-right">
                        <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[11px] font-medium text-ok hover:underline">
                          wa.me <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!items && (
        <div className="flex justify-center">
          <button type="button" onClick={() => setItems(rowsToItems(SAMPLE_DISPATCH))} className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3.5 py-2 text-xs hover:border-brass">
            <Sparkles className="h-3.5 w-3.5 text-brass" /> Try sample batch
          </button>
        </div>
      )}
    </div>
  );
}
