const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 366;

function parseIsoDate(value?: string): number | null {
  if (!value || !ISO_DATE.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  // Date.parse rolls impossible dates over (Feb 30 becomes Mar 2), so compare the round trip.
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) return null;
  return time;
}

/**
 * Monday to Friday days in an inclusive range; holidays are not considered.
 * Returns null when the range is missing, malformed, inverted or longer than a year.
 */
export function countBusinessDays(startDate?: string, endDate?: string): number | null {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (start === null || end === null || end < start || end - start > MAX_RANGE_DAYS * DAY_MS) return null;

  let days = 0;
  for (let time = start; time <= end; time += DAY_MS) {
    const weekday = new Date(time).getUTCDay();
    if (weekday !== 0 && weekday !== 6) days += 1;
  }
  return days;
}
