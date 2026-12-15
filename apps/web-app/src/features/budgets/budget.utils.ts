export type EventBudgetLifecycle = 'upcoming' | 'active' | 'ended';

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function getTodayDateKey(): string {
  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatIsoDateShort(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day) {
    return isoDate;
  }
  return SHORT_DATE_FORMATTER.format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatDateRangeLabel(startDate: string | null, endDate: string | null): string {
  if (!startDate && !endDate) return '';
  if (startDate && endDate) {
    return `${formatIsoDateShort(startDate)} – ${formatIsoDateShort(endDate)}`;
  }
  return formatIsoDateShort(startDate ?? endDate ?? '');
}

export function getEventBudgetLifecycle(
  startDate: string | null,
  endDate: string | null,
  today: string = getTodayDateKey(),
): EventBudgetLifecycle {
  if (startDate && today < startDate) {
    return 'upcoming';
  }
  if (endDate && today > endDate) {
    return 'ended';
  }
  return 'active';
}
