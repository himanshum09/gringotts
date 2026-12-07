import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { queryClient } from '@/lib/query-client';
import { AccountsPage } from '@/pages/AccountsPage';
import { BudgetingPage } from '@/pages/BudgetingPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { DebtPage } from '@/pages/DebtPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { SpendingPage } from '@/pages/SpendingPage';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="spending" element={<SpendingPage />} />
            <Route path="budgeting" element={<BudgetingPage />} />
            <Route path="debt" element={<DebtPage />} />
            <Route path="accounts" element={<AccountsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
