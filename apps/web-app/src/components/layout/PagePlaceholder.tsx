import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface PagePlaceholderProps {
  title: string;
  description: string;
  milestone: string;
  icon: LucideIcon;
  highlights: string[];
}

export function PagePlaceholder({
  title,
  description,
  milestone,
  icon: Icon,
  highlights,
}: PagePlaceholderProps) {
  return (
    <section className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/15 text-primary sm:size-11">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{description}</p>
          </div>
        </div>

        <Badge variant="default" className="px-3 py-1">
          {milestone}
        </Badge>
      </div>

      <Card className="gap-4 py-5 sm:py-6">
        <CardHeader className="px-4 sm:px-6">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-text-muted">
            Planned Capabilities
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 sm:px-6">
          <ul className="grid gap-3 sm:grid-cols-2">
            {highlights.map(item => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-secondary/60 px-3.5 py-3 text-sm text-muted-foreground sm:px-4"
              >
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
