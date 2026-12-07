import { LayoutDashboard } from 'lucide-react';
import { PagePlaceholder } from '@/components/layout/PagePlaceholder';

export function DashboardPage() {
  return (
    <PagePlaceholder
      title="Dashboard"
      description="Unified snapshot of net worth, monthly cash flow, budget health, and upcoming loan EMIs."
      milestone="Coming in FE-2 & FE-7: Dashboard Overview"
      icon={LayoutDashboard}
      highlights={[
        'Multi-currency Assets vs Liabilities and Net Worth KPIs',
        'Monthly income, expenses, net savings, and savings rate summary',
        'Top spending categories chart and recent transactions feed',
        'Budget progress alerts and upcoming loan EMI schedule',
      ]}
    />
  );
}
