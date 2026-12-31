import { ToolShell } from '@/components/ToolShell';
import { MsmedInterestClient } from '@/tools/t11-msmed/MsmedInterestClient';

export default function MsmedInterestPage() {
  return (
    <ToolShell
      id="T11"
      title="MSMED Sec 16 Late-Payment Interest & Reminder"
      subtitle="Calculate compound interest with monthly rests at 3× the RBI Bank Rate (default 6.25% to 18.75% p.a., editable) and copy English or Hindi reminder drafts."
      note="Section 16 interest is not deductible as a business expense (Sec 23 MSMED Act). Verify current RBI Bank Rate before formal filings."
    >
      <MsmedInterestClient />
    </ToolShell>
  );
}
