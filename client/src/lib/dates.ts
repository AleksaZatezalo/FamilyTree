const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "1950-03-12" → "12 Mar 1950"; unparsable input is returned unchanged. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const match = ISO_DATE.exec(value);
  if (!match) return value;
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? value : formatter.format(date);
}

/** A full date ("12 Mar 1950") or, when only the year is known, the year ("1950"). */
export function formatDateOrYear(
  date: string | null | undefined,
  year: number | null | undefined,
): string {
  if (date) return formatDate(date);
  return year ? String(year) : '';
}

/** "1999 – 2010", "since 1999", "until 2010" or an empty string. */
export function formatYearRange(start: string | null, end: string | null): string {
  const from = start?.slice(0, 4);
  const to = end?.slice(0, 4);
  if (from && to) return `${from} – ${to}`;
  if (from) return `since ${from}`;
  if (to) return `until ${to}`;
  return '';
}

export function formatLongDate(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
