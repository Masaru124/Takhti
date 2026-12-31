import { ToolShell } from '@/components/ToolShell';
import { HsnLookupClient } from '@/tools/t03-hsn/HsnLookupClient';

export default function HsnLookupPage() {
  return (
    <ToolShell
      id="T03"
      title="Offline HSN / SAC Lookup"
      subtitle="Instant offline search across 22,470 Indian HSN/SAC codes (21,789 HSN + 681 SAC) — filter by digits (2/4/6/8), chapter, or keyword, or import a newer CBIC file."
      note="Descriptions sourced from MIT-licensed vikasrami/India-HSN-SAC-Master (CBIC-derived, May 2026). GST rates are intentionally omitted because rates changed in September 2025 and vary by sub-condition — always confirm current rates on cbic-gst.gov.in."
    >
      <HsnLookupClient />
    </ToolShell>
  );
}
