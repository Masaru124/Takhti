import { ToolShell } from '@/components/ToolShell';
import { ItcAgingClient } from '@/tools/t06-aging/ItcAgingClient';

export default function ItcAgingPage() {
  return (
    <ToolShell
      id="T06"
      title="180-Day ITC & Sec 43B(h) Aging Checker"
      subtitle="Track unpaid supplier bills against the 180-day ITC reversal clock (CGST Rule 37) and 15/45-day MSME payment limits before March 31."
      note="Section 43B(h) applies to Micro & Small enterprises only (Medium excluded). Verify applicability for Udyam-registered traders with your CA."
    >
      <ItcAgingClient />
    </ToolShell>
  );
}
