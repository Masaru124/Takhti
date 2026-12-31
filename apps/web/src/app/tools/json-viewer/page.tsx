import { ToolShell } from '@/components/ToolShell';
import { JsonViewerClient } from '@/tools/t07-json-viewer/JsonViewerClient';

export default function JsonViewerPage() {
  return (
    <ToolShell
      id="T07"
      title="GSTR-1 / GSTR-3B JSON Viewer & Sanity Checker"
      subtitle="Turn unreadable GST portal JSON files into clean tables with summed totals and formula-safe Excel/CSV exports — 100% in browser RAM."
    >
      <JsonViewerClient />
    </ToolShell>
  );
}
