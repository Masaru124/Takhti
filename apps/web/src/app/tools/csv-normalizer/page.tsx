import { ToolShell } from '@/components/ToolShell';
import { CsvNormalizerClient } from '@/tools/t10-normalizer/CsvNormalizerClient';

export default function CsvNormalizerPage() {
  return (
    <ToolShell
      id="T10"
      title="Tally / Zoho / Excel Column Normalizer"
      subtitle="Automatically skip title rows, trim spaces, normalize Indian dates & comma numbers, deduplicate rows, and export clean UTF-8 CSV/XLSX."
    >
      <CsvNormalizerClient />
    </ToolShell>
  );
}
