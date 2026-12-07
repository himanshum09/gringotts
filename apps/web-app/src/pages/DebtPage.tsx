import { Landmark } from 'lucide-react';
import { PagePlaceholder } from '@/components/layout/PagePlaceholder';

export function DebtPage() {
  return (
    <PagePlaceholder
      title="Debt"
      description="Monitor active loans, principal repayment progress, interest rates, and upcoming EMIs."
      milestone="Coming in FE-6: Loans & EMI Tracker"
      icon={Landmark}
      highlights={[
        'Total outstanding debt, paid principal, and monthly EMI summary',
        'Per-loan repayment progress bars backed by exact BigInt math',
        'Chronological upcoming EMI due dates list',
        'Attach and update loan details for loan-type financial accounts',
      ]}
    />
  );
}
