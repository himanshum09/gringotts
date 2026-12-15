import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  ChevronDown,
  Landmark,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Sparkles,
  Tags,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { BrandLogo } from '@/components/BrandLogo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { AiAssistantPanel } from '@/features/assistant/components/AiAssistantPanel';
import { useAssistantConversation } from '@/features/assistant/hooks';
import { useCurrentUser, useLogout } from '@/features/auth/useAuth';
import { checkApiHealth } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/spending', label: 'Spending', icon: ArrowLeftRight, end: false },
  { to: '/budgeting', label: 'Budgeting', icon: PieChart, end: false },
  { to: '/debt', label: 'Debt', icon: Landmark, end: false },
  { to: '/accounts', label: 'Accounts', icon: Wallet, end: false },
  { to: '/categories', label: 'Categories', icon: Tags, end: false },
] as const;

export function AppShell() {
  const [aiSidebarOpen, setAiSidebarOpen] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileAiOpen, setMobileAiOpen] = useState(false);

  const assistantConversation = useAssistantConversation();
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();

  const userEmail = user?.email ?? '';
  const localPart = userEmail.split('@')[0];
  const displayName = localPart && localPart.length > 0 ? localPart : 'Account';
  const userInitial = displayName.charAt(0).toUpperCase();

  function handleLogout() {
    setMobileNavOpen(false);
    logoutMutation.mutate();
  }

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: checkApiHealth,
    retry: false,
    refetchInterval: 30_000,
  });

  const apiStatus = healthQuery.isPending
    ? {
        label: 'Checking API',
        dotClass: 'bg-warning animate-pulse',
        badgeVariant: 'warning' as const,
      }
    : healthQuery.isSuccess
      ? { label: 'API Online', dotClass: 'bg-positive', badgeVariant: 'positive' as const }
      : { label: 'API Offline', dotClass: 'bg-destructive', badgeVariant: 'destructive' as const };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border bg-card/85 px-3 backdrop-blur-md sm:px-4 lg:h-16 lg:gap-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3 lg:gap-6">
          <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Open navigation menu"
                className="lg:hidden"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="gap-0 p-0">
              <SheetHeader className="border-b border-border px-4 py-4">
                <div className="flex items-center gap-2.5">
                  <BrandLogo className="size-8 shadow-md shadow-primary/20" />
                  <div className="leading-tight">
                    <SheetTitle>Fin-Folio</SheetTitle>
                    <SheetDescription className="text-[11px]">
                      Finance Intelligence
                    </SheetDescription>
                  </div>
                </div>
              </SheetHeader>

              <nav aria-label="Mobile navigation" className="flex flex-1 flex-col gap-1 p-3">
                {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={() => {
                      setMobileNavOpen(false);
                    }}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-primary/15 text-foreground ring-1 ring-primary/30'
                          : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      )
                    }
                  >
                    <Icon className="size-4 shrink-0" />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </nav>

              <Separator />

              <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Backend status</span>
                  <Badge variant={apiStatus.badgeVariant} title="Backend health status (/health)">
                    <span className={cn('size-2 rounded-full', apiStatus.dotClass)} />
                    <span>{apiStatus.label}</span>
                  </Badge>
                </div>

                {user && (
                  <>
                    <Separator />
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary ring-1 ring-primary/30">
                        {userInitial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleLogout}
                      disabled={logoutMutation.isPending}
                      className="min-h-10 w-full justify-center text-destructive hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                    >
                      {logoutMutation.isPending ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <LogOut className="size-4" />
                      )}
                      <span>{logoutMutation.isPending ? 'Signing out…' : 'Sign out'}</span>
                    </Button>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>

          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo className="size-8 shadow-lg shadow-primary/20 lg:size-9" />
            <div className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
                Fin-Folio
              </span>
              <span className="hidden text-[11px] text-text-muted sm:block">
                Finance Intelligence
              </span>
            </div>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-primary/15 text-foreground ring-1 ring-primary/30'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )
                }
              >
                <Icon className="size-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Badge
            variant={apiStatus.badgeVariant}
            title="Backend health status (/health)"
            className="hidden py-1 lg:inline-flex"
          >
            <span className={cn('size-2 rounded-full', apiStatus.dotClass)} />
            <span>{apiStatus.label}</span>
          </Badge>

          <Sheet open={mobileAiOpen} onOpenChange={setMobileAiOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="Open AI Finance Assistant"
                className="min-h-9 lg:hidden"
              >
                <Sparkles className="size-4 text-primary" />
                <span className="hidden sm:inline">AI Assistant</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="h-dvh gap-0 overflow-hidden p-0">
              <SheetTitle className="sr-only">AI Finance Assistant</SheetTitle>
              <SheetDescription className="sr-only">
                Chat with the Fin-Folio AI Finance Assistant about your accounts, spending, budgets,
                and loans
              </SheetDescription>
              <AiAssistantPanel conversation={assistantConversation} variant="sheet" />
            </SheetContent>
          </Sheet>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setAiSidebarOpen(prev => !prev);
            }}
            className="hidden lg:inline-flex"
          >
            {aiSidebarOpen ? (
              <>
                <PanelLeftClose className="size-4 text-primary" />
                <span>Collapse AI View</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="size-4 text-primary" />
                <span>Open AI View</span>
              </>
            )}
          </Button>

          {user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Account menu"
                  className="hidden max-w-[200px] gap-2 pl-2 lg:inline-flex"
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/20 text-[11px] font-semibold text-primary">
                    {userInitial}
                  </span>
                  <span className="truncate text-xs font-medium">{displayName}</span>
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col gap-0.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {displayName}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">{user.email}</span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  disabled={logoutMutation.isPending}
                  onSelect={handleLogout}
                >
                  {logoutMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <LogOut className="size-4" />
                  )}
                  <span>{logoutMutation.isPending ? 'Signing out…' : 'Sign out'}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {aiSidebarOpen && (
          <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-80 shrink-0 flex-col border-r border-border bg-card/75 backdrop-blur-md lg:flex">
            <AiAssistantPanel conversation={assistantConversation} variant="sidebar" />
          </aside>
        )}

        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
