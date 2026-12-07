import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border-subtle bg-bg-surface text-accent-primary">
        <Compass className="h-7 w-7" />
      </div>
      <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-accent-primary">
        404 — Page Not Found
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-text-primary">
        We couldn&apos;t find that route
      </h1>
      <p className="mt-2 max-w-md text-sm text-text-secondary">
        The page you requested doesn&apos;t exist or hasn&apos;t been added to Fin-Folio yet.
      </p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-accent-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-primary/90"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to Dashboard</span>
      </Link>
    </section>
  );
}
