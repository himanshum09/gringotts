import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-foreground">
      <div className="flex flex-col items-center gap-4">
        <BrandLogo className="size-12 shadow-lg shadow-primary/25" />
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Verifying your session…</span>
        </div>
      </div>
    </div>
  );
}
