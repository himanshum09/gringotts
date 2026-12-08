const CALENDAR_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

export type EmiDueUrgency = 'overdue' | 'due_soon' | 'upcoming';

export interface EmiDueStatus {
  urgency: EmiDueUrgency;
  daysDiff: number;
  relativeLabel: string;
  formattedDate: string;
}

function parseCalendarDateToUtcMs(value: string): number | null {
  if (!CALENDAR_DATE_REGEX.test(value)) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return utcDate.getTime();
}

export function isValidCalendarDate(value: string): boolean {
  return parseCalendarDateToUtcMs(value) !== null;
}

export function formatShortCalendarDate(dateStr: string): string {
  const utcMs = parseCalendarDateToUtcMs(dateStr);
  if (utcMs === null) {
    return dateStr;
  }
  return SHORT_DATE_FORMATTER.format(new Date(utcMs));
}

export function getTodayCalendarDate(now: Date = new Date()): string {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getEmiDueStatus(nextDueDate: string, now: Date = new Date()): EmiDueStatus {
  const dueUtcMs = parseCalendarDateToUtcMs(nextDueDate);
  const formattedDate =
    dueUtcMs === null ? nextDueDate : SHORT_DATE_FORMATTER.format(new Date(dueUtcMs));

  if (dueUtcMs === null) {
    return {
      urgency: 'upcoming',
      daysDiff: 0,
      relativeLabel: nextDueDate,
      formattedDate,
    };
  }

  const todayUtcMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const daysDiff = Math.round((dueUtcMs - todayUtcMs) / MS_PER_DAY);

  if (daysDiff < 0) {
    return {
      urgency: 'overdue',
      daysDiff,
      relativeLabel: `Overdue by ${String(Math.abs(daysDiff))}d`,
      formattedDate,
    };
  }

  if (daysDiff === 0) {
    return {
      urgency: 'due_soon',
      daysDiff: 0,
      relativeLabel: 'Due today',
      formattedDate,
    };
  }

  if (daysDiff <= 7) {
    return {
      urgency: 'due_soon',
      daysDiff,
      relativeLabel: `Due in ${String(daysDiff)}d`,
      formattedDate,
    };
  }

  return {
    urgency: 'upcoming',
    daysDiff,
    relativeLabel: `Due in ${String(daysDiff)}d`,
    formattedDate,
  };
}
