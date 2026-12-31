import { ToolShell } from '@/components/ToolShell';
import { PdfToolkitClient } from '@/tools/t09-pdf-toolkit/PdfToolkitClient';

export default function PdfToolkitPage() {
  return (
    <ToolShell
      id="T09"
      title="Invoice PDF Toolkit"
      subtitle="Merge, rotate, watermark, and destructively redact invoice PDFs inside browser RAM using local pdf-lib & pdfjs-dist (zero CDN)."
    >
      <PdfToolkitClient />
    </ToolShell>
  );
}
