import { ToolShell } from '@/components/ToolShell';
import { SalesLinterClient } from '@/tools/t02-sales-linter/SalesLinterClient';

export default function SalesLinterPage() {
  return (
    <ToolShell
      id="T02"
      title="Sales Register Pre-Flight Linter"
      subtitle="Catch Rule 46 serial errors, sequence gaps, Place of Supply vs CGST/SGST/IGST mismatches, HSN digit lengths, and rounding drift before filing or sending."
      note="Runs 100% locally in your browser with formula-safe CSV/XLSX exports. Remember: Turn on 'Multiple line items per invoice' if one invoice spans several rows."
    >
      <SalesLinterClient />
    </ToolShell>
  );
}
