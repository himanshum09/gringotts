import { PieChart } from 'lucide-react';
import { PagePlaceholder } from '@/components/layout/PagePlaceholder';

export function BudgetingPage() {
  return (
    <PagePlaceholder
      title="Budgeting"
      description="Set overall and category-specific monthly budgets with real-time progress tracking."
      milestone="Coming in FE-5: Monthly Budgets"
      icon={PieChart}
      highlights={[
        'Overall and per-category monthly budgets with subcategory roll-up',
        'On-track, warning (80–100%), and exceeded (>100%) status indicators',
        'Month switcher and multi-currency budget summary',
        'Quick create, edit, and delete budget workflows',
      ]}
    />
  );
}
