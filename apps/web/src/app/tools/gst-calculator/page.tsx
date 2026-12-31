import { ToolShell } from '@/components/ToolShell';
import { GstCalculatorClient } from '@/tools/t04-calculator/GstCalculatorClient';

export default function GstCalculatorPage() {
  return (
    <ToolShell
      id="T04"
      title="GST Split & Multi-Line Calculator"
      subtitle="Integer-paisa GST arithmetic (zero floating-point drift) with inclusive/exclusive mode, discounts, cess, and Indian rupee words."
    >
      <GstCalculatorClient />
    </ToolShell>
  );
}
