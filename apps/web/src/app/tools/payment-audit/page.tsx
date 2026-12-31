import { ToolShell } from '@/components/ToolShell';
import { PaymentAuditClient } from '@/tools/t12-payment-audit/PaymentAuditClient';

export default function PaymentAuditPage() {
  return (
    <ToolShell
      id="T12"
      title="Bank Statement ↔ Paid Invoice Audit"
      subtitle="Catch invoices marked 'Paid' with no real bank credit, bounced/reversed UPI or cheque entries, and TDS-adjusted net settlements (0.1%/1%/2%/5%/10%)."
      note="Audits strictly against the uploaded statement date range (HDFC/ICICI/SBI/Axis CSV or XLSX). Lump-sum gateway payouts (Razorpay/PhonePe net of MDR) require checking against the gateway settlement report."
    >
      <PaymentAuditClient />
    </ToolShell>
  );
}
