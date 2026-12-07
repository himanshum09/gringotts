import { ArrowLeftRight } from 'lucide-react';
import { PagePlaceholder } from '@/components/layout/PagePlaceholder';

export function SpendingPage() {
  return (
    <PagePlaceholder
      title="Spending"
      description="Track income, expenses, own-account transfers, and category breakdowns."
      milestone="Coming in FE-3 & FE-4: Transactions & Categories"
      icon={ArrowLeftRight}
      highlights={[
        'Filtered, paginated transaction ledger with search and status badges',
        'Create/edit income, expense, and paired own-account transfers',
        'System + custom user category tree management',
        'Monthly category breakdown charts excluding internal transfers',
      ]}
    />
  );
}
