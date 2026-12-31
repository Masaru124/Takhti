import { ToolShell } from '@/components/ToolShell';
import { Gstr2bDiffClient } from '@/tools/t05-reconcile/Gstr2bDiffClient';

export default function Gstr2bDiffPage() {
  return (
    <ToolShell
      id="T05"
      title="Purchase Register ↔ GSTR-2B / IMS Diff Tool"
      subtitle="3-pass deterministic reconciliation scoped strictly by supplier GSTIN and document type — flags tax-head mismatches, duplicates, and IMS deemed-acceptance risks."
      note="IMS draft suggestions (A / P / R) are review aids exported locally; Takhti never connects to or uploads actions to the GST portal."
    >
      <Gstr2bDiffClient />
    </ToolShell>
  );
}
