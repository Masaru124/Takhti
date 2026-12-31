import { ToolShell } from '@/components/ToolShell';
import { GstinInspectorClient } from '@/tools/t01-gstin/GstinInspectorClient';

export default function GstinInspectorPage() {
  return (
    <ToolShell
      id="T01"
      title="Batch GSTIN Inspector"
      subtitle="Verify 15-character structure, state codes (incl. merged 26, Ladakh 38, 97, 99), PAN entity type, Mod-36 checksum, and duplicates — 100% locally."
      note="Valid checksum ≠ active registration. Offline checks cannot query GSTN for suspended/cancelled status — use the Live link per row to confirm on services.gst.gov.in."
    >
      <GstinInspectorClient />
    </ToolShell>
  );
}
