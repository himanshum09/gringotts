import {
  Archive,
  Building2,
  CreditCard,
  HandCoins,
  Landmark,
  Loader2,
  Pencil,
  PiggyBank,
  RotateCcw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  ACCOUNT_TYPE_META,
  isLiabilityAccountType,
  type AccountType,
  type FinancialAccount,
} from './accounts.types';

const ACCOUNT_TYPE_ICON: Record<AccountType, LucideIcon> = {
  savings_account: PiggyBank,
  current_account: Landmark,
  wallet: Wallet,
  investment: TrendingUp,
  credit_card: CreditCard,
  loan: HandCoins,
};

interface AccountCardProps {
  account: FinancialAccount;
  onEdit: (account: FinancialAccount) => void;
  onArchive: (account: FinancialAccount) => void;
  onRestore: (account: FinancialAccount) => void;
  isRestoring?: boolean;
}

export function AccountCard({
  account,
  onEdit,
  onArchive,
  onRestore,
  isRestoring = false,
}: AccountCardProps) {
  const Icon = ACCOUNT_TYPE_ICON[account.type];
  const meta = ACCOUNT_TYPE_META[account.type];
  const isLiability = isLiabilityAccountType(account.type);
  const balanceNumber = Number(account.balance);

  const formattedBalance = formatCurrency(account.balance, account.currency);
  const balanceColorClass =
    balanceNumber > 0 ? 'text-positive' : balanceNumber < 0 ? 'text-negative' : 'text-foreground';

  return (
    <Card
      className={cn(
        'gap-4 border-border bg-card/95 py-4 transition-colors hover:border-border-strong sm:py-5',
        !account.isActive && 'border-dashed opacity-75',
      )}
    >
      <CardHeader className="flex flex-row items-start justify-between gap-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <div
            className={cn(
              'mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl',
              isLiability ? 'bg-negative/12 text-negative' : 'bg-primary/15 text-primary',
            )}
          >
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-foreground" title={account.name}>
              {account.name}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[11px]">
                {meta.shortLabel}
              </Badge>
              <Badge variant="outline" className="text-[11px]">
                {account.currency}
              </Badge>
              {!account.isActive && (
                <Badge variant="warning" className="text-[11px]">
                  Archived
                </Badge>
              )}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 px-4 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs text-text-muted">Current balance</p>
          <p
            className={cn(
              'mt-0.5 truncate text-2xl font-semibold tracking-tight tabular-nums',
              balanceColorClass,
            )}
            title={formattedBalance}
          >
            {formattedBalance}
          </p>
        </div>

        <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          {account.institutionName && (
            <div className="flex min-w-0 items-center gap-1.5">
              <Building2 className="size-3.5 shrink-0 text-text-muted" />
              <span className="truncate" title={account.institutionName}>
                {account.institutionName}
              </span>
            </div>
          )}

          {account.creditLimit && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-secondary/60 px-2.5 py-1.5">
              <span className="text-text-muted">Credit limit</span>
              <span className="font-medium text-foreground tabular-nums">
                {formatCurrency(account.creditLimit, account.currency)}
              </span>
            </div>
          )}
        </div>
      </CardContent>

      <CardFooter className="mt-auto flex items-center justify-end gap-2 border-t border-border/70 px-4 pt-3 sm:px-5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onEdit(account);
          }}
          className="min-h-9"
        >
          <Pencil className="size-3.5" />
          <span>Edit</span>
        </Button>

        {account.isActive ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onArchive(account);
            }}
            className="min-h-9 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Archive className="size-3.5" />
            <span>Archive</span>
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRestoring}
            onClick={() => {
              onRestore(account);
            }}
            className="min-h-9"
          >
            {isRestoring ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RotateCcw className="size-3.5" />
            )}
            <span>Restore</span>
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}
