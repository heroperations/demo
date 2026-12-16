const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Demo company timezone, so dates read the same on any presenter's laptop. */
const timeZone = 'America/Chicago';

export const money = (cents: number): string => currency.format(cents / 100);

export const dateTime = (iso: string): string =>
  new Date(iso).toLocaleString('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Formats a calendar date (YYYY-MM-DD) without shifting it across timezones. */
export const day = (isoDate: string): string =>
  new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

export const hoursBetween = (from: string, to: string): number =>
  Math.round(((Date.parse(to) - Date.parse(from)) / 3_600_000) * 100) / 100;

export const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;
