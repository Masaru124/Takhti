'use client';

import { useState } from 'react';
import { Download, ShieldAlert } from 'lucide-react';

type Mode = 'watermark' | 'merge' | 'split' | 'rotate' | 'redact';

function parsePageRanges(spec: string, totalPages: number): number[] {
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(t);
    if (range?.[1] && range[2]) {
      const a = Math.max(1, Number(range[1]));
      const b = Math.min(totalPages, Number(range[2]));
      for (let p = a; p <= b; p++) out.add(p - 1);
    } else if (/^\d+$/.test(t)) {
      const p = Number(t);
      if (p >= 1 && p <= totalPages) out.add(p - 1);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

function downloadBytes(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PdfToolkitClient() {
  const [mode, setMode] = useState<Mode>('watermark');
  const [files, setFiles] = useState<File[]>([]);
  const [stamp, setStamp] = useState('COPY');
  const [pageRange, setPageRange] = useState('1');
  const [rotateDeg, setRotateDeg] = useState(90);
  // Redaction box normalized percentage (0..100)
  const [rx, setRx] = useState(5);
  const [ry, setRy] = useState(5);
  const [rw, setRw] = useState(90);
  const [rh, setRh] = useState(25);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runTool = async () => {
    if (files.length === 0) {
      setError('Select at least one PDF file.');
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);

    try {
      const { PDFDocument, StandardFonts, degrees, rgb } = await import('pdf-lib');

      if (mode === 'merge') {
        const merged = await PDFDocument.create();
        for (const f of files) {
          const src = await PDFDocument.load(await f.arrayBuffer());
          const pages = await merged.copyPages(src, src.getPageIndices());
          for (const p of pages) merged.addPage(p);
        }
        downloadBytes(await merged.save(), 'takhti-merged.pdf');
        setStatus(`Merged ${files.length} PDF(s) cleanly.`);
        return;
      }

      const first = files[0]!;
      const bytes = await first.arrayBuffer();

      if (mode === 'split') {
        const src = await PDFDocument.load(bytes);
        const indices = parsePageRanges(pageRange, src.getPageCount());
        if (indices.length === 0) {
          throw new Error(`No valid pages in "${pageRange}" (PDF has ${src.getPageCount()} page(s)).`);
        }
        const out = await PDFDocument.create();
        const copied = await out.copyPages(src, indices);
        for (const p of copied) out.addPage(p);
        downloadBytes(await out.save(), 'takhti-split.pdf');
        setStatus(`Extracted ${indices.length} page(s) from ${src.getPageCount()} total.`);
        return;
      }

      if (mode === 'watermark') {
        const doc = await PDFDocument.load(bytes);
        const font = await doc.embedFont(StandardFonts.HelveticaBold);
        for (const page of doc.getPages()) {
          const { width, height } = page.getSize();
          page.drawText(stamp.trim() || 'COPY', {
            x: width * 0.25,
            y: height * 0.45,
            size: 56,
            font,
            color: rgb(0.72, 0.23, 0.16),
            opacity: 0.22,
            rotate: degrees(35),
          });
        }
        downloadBytes(await doc.save(), 'takhti-watermarked.pdf');
        setStatus(`Applied "${stamp}" watermark locally.`);
        return;
      }

      if (mode === 'rotate') {
        const doc = await PDFDocument.load(bytes);
        for (const page of doc.getPages()) {
          page.setRotation(degrees((page.getRotation().angle + rotateDeg) % 360));
        }
        downloadBytes(await doc.save(), 'takhti-rotated.pdf');
        setStatus(`Rotated all pages by ${rotateDeg}°.`);
        return;
      }

      // TRUE DESTRUCTIVE RASTER REDACTION (canvas flatten removes selectable text stream!)
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
      const srcPdf = await loadingTask.promise;
      const outDoc = await PDFDocument.create();
      outDoc.setTitle('');
      outDoc.setAuthor('');
      outDoc.setSubject('');
      outDoc.setKeywords([]);

      for (let pageNo = 1; pageNo <= srcPdf.numPages; pageNo++) {
        const srcPage = await srcPdf.getPage(pageNo);
        const viewport = srcPage.getViewport({ scale: 1.5 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        await srcPage.render({ canvas, canvasContext: ctx, viewport }).promise;

        // Paint opaque black redaction box over chosen region BEFORE exporting raster image
        ctx.fillStyle = '#000000';
        ctx.fillRect(
          (rx / 100) * canvas.width,
          (ry / 100) * canvas.height,
          (rw / 100) * canvas.width,
          (rh / 100) * canvas.height,
        );

        const pngDataUrl = canvas.toDataURL('image/png');
        const pngBytes = Uint8Array.from(atob(pngDataUrl.split(',')[1] ?? ''), (c) => c.charCodeAt(0));
        const img = await outDoc.embedPng(pngBytes);
        const origVp = srcPage.getViewport({ scale: 1 });
        const outPage = outDoc.addPage([origVp.width, origVp.height]);
        outPage.drawImage(img, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }

      downloadBytes(await outDoc.save(), 'takhti-redacted.pdf');
      setStatus(`Destructively redacted ${srcPdf.numPages} page(s) — underlying text stream stripped.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['watermark', 'Watermark'],
            ['merge', 'Merge PDFs'],
            ['split', 'Split Pages'],
            ['rotate', 'Rotate'],
            ['redact', 'True Redact (Flatten)'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => { setMode(k); setStatus(null); setError(null); }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
              mode === k ? 'bg-ink text-paper' : 'border border-rule bg-surface text-ink-secondary hover:border-brass'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-4 rounded-xl border border-rule bg-surface p-5">
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">
            {mode === 'merge' ? 'Select 2+ PDF files to merge' : 'Select a PDF file'}
          </span>
          <input
            type="file"
            accept=".pdf,application/pdf"
            multiple={mode === 'merge'}
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            className="block w-full rounded-lg border border-rule bg-paper p-2 text-xs"
          />
          {files.length > 0 && (
            <span className="text-[11px] text-ok">{files.map((f) => f.name).join(', ')}</span>
          )}
        </label>

        {mode === 'split' && (
          <label className="block max-w-xs space-y-1 text-xs">
            <span className="font-medium text-ink-secondary">Pages to extract (e.g. 1-2, 4)</span>
            <input type="text" value={pageRange} onChange={(e) => setPageRange(e.target.value)} placeholder="1-2, 4" className="w-full rounded-lg border border-rule bg-paper px-3 py-1.5 font-mono-data text-xs" />
          </label>
        )}

        {mode === 'watermark' && (
          <label className="block max-w-xs space-y-1 text-xs">
            <span className="font-medium text-ink-secondary">Watermark Text</span>
            <input type="text" value={stamp} onChange={(e) => setStamp(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs" />
          </label>
        )}

        {mode === 'rotate' && (
          <label className="block max-w-xs space-y-1 text-xs">
            <span className="font-medium text-ink-secondary">Rotation Angle</span>
            <select value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))} className="w-full rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs">
              <option value={90}>90° Clockwise</option>
              <option value={180}>180°</option>
              <option value={270}>270° Clockwise</option>
            </select>
          </label>
        )}

        {mode === 'redact' && (
          <div className="space-y-3 rounded-lg border border-warn/40 bg-warn/5 p-3.5 text-xs">
            <div className="flex items-start gap-2 text-warn">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>True destructive redaction:</strong> Renders pages to bitmap via local{' '}
                <code className="font-mono-data">pdfjs-dist</code>, burns solid black boxes, and
                rebuilds an image-only PDF so redacted text <strong>cannot be selected or copied</strong>.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="space-y-1"><span className="text-ink-secondary">Left (%)</span><input type="number" min={0} max={100} value={rx} onChange={(e) => setRx(Number(e.target.value))} className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data" /></label>
              <label className="space-y-1"><span className="text-ink-secondary">Top (%)</span><input type="number" min={0} max={100} value={ry} onChange={(e) => setRy(Number(e.target.value))} className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data" /></label>
              <label className="space-y-1"><span className="text-ink-secondary">Width (%)</span><input type="number" min={1} max={100} value={rw} onChange={(e) => setRw(Number(e.target.value))} className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data" /></label>
              <label className="space-y-1"><span className="text-ink-secondary">Height (%)</span><input type="number" min={1} max={100} value={rh} onChange={(e) => setRh(Number(e.target.value))} className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data" /></label>
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={busy || files.length === 0}
          onClick={() => void runTool()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-xs font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" />
          {busy ? 'Processing locally...' : 'Process & Download PDF'}
        </button>
      </div>

      {error && <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">{error}</div>}
      {status && <div className="rounded-lg border border-ok/30 bg-ok/5 px-3 py-2 text-xs text-ok">{status}</div>}
    </div>
  );
}
