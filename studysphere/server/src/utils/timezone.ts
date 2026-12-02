const WEEKDAY_MAP: Record<string, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

/**
 * Extracts calendar and clock parts for a UTC Date rendered in an IANA timezone.
 */
export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const lookup = new Map(parts.map((part) => [part.type, part.value]));

  const year = Number(lookup.get('year'));
  const month = Number(lookup.get('month'));
  const day = Number(lookup.get('day'));
  const rawHour = Number(lookup.get('hour'));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(lookup.get('minute'));
  const weekdayLabel = lookup.get('weekday') ?? 'Mon';
  const dayOfWeek = WEEKDAY_MAP[weekdayLabel] ?? 1;

  return { year, month, day, hour, minute, dayOfWeek };
}

/**
 * Returns YYYY-MM-DD for a UTC Date in the target IANA timezone (e.g. Asia/Kolkata).
 */
export function getDateKeyInTimezone(date: Date, timeZone: string): string {
  const { year, month, day } = getZonedParts(date, timeZone);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function getDayOfWeekInTimezone(date: Date, timeZone: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  return getZonedParts(date, timeZone).dayOfWeek;
}

export function getMinutesSinceMidnightInTimezone(date: Date, timeZone: string): number {
  const { hour, minute } = getZonedParts(date, timeZone);
  return hour * 60 + minute;
}

/**
 * Computes signed calendar-day difference (targetDateKey - baseDateKey) in days.
 */
export function diffDateKeys(baseDateKey: string, targetDateKey: string): number {
  const [by = 1970, bm = 1, bd = 1] = baseDateKey.split('-').map(Number);
  const [ty = 1970, tm = 1, td = 1] = targetDateKey.split('-').map(Number);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

/**
 * Computes calendar days from `now` until `targetUtc` in the specified IANA timezone.
 */
export function diffCalendarDaysInTimezone(now: Date, targetUtc: Date, timeZone: string): number {
  const todayKey = getDateKeyInTimezone(now, timeZone);
  const targetKey = getDateKeyInTimezone(targetUtc, timeZone);
  return diffDateKeys(todayKey, targetKey);
}

/**
 * Shifts a YYYY-MM-DD key by `deltaDays` calendar days.
 */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}
