import { Wallet } from 'lucide-react';
import { PagePlaceholder } from '@/components/layout/PagePlaceholder';

export function AccountsPage() {
  return (
    <PagePlaceholder
      title="Accounts"
      description="Manage bank accounts, wallets, investments, credit cards, and loan accounts."
      milestone="Coming in FE-2: Accounts & Net Worth"
      icon={Wallet}
      highlights={[
        'Grouped Assets vs Liabilities view with multi-currency Net Worth totals',
        'Create accounts with type-specific rules (e.g., credit limit on credit cards)',
        'Edit account metadata and soft-archive/reactivate accounts',
        'Filter by account type and toggle archived accounts',
      ]}
    />
  );
}
