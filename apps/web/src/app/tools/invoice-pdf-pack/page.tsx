import { ToolShell } from '@/components/ToolShell';
import { BatchPdfPackClient } from '@/tools/t08-pdf-pack/BatchPdfPackClient';

export default function BatchPdfPackPage() {
  return (
    <ToolShell
      id="T08"
      title="Batch Invoice PDF Pack"
      subtitle="Render A4 Tax Invoice PDFs locally into a ZIP (optional UPI QR) with filename sanitization and WhatsApp share links."
      note="No WhatsApp Business API or backend required. Run your sheet through T02 Sales Linter first to verify GSTINs, PoS, and HSN lengths."
    >
      <BatchPdfPackClient />
    </ToolShell>
  );
}
