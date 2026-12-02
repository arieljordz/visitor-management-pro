// utils/timezone.ts
const NARROW_NBSP = new RegExp(String.fromCharCode(0x202f), "g");

/** "Thu, Dec 3, 2026, 2:30 PM GMT+8" in the site's zone, for emails. */
export const formatInZone = (date: Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  })
    .format(date)
    // ICU puts a narrow no-break space (U+202F) before AM/PM; plain spaces read better in text email.
    .replace(NARROW_NBSP, " ");

/** True for IANA zone names the runtime knows, e.g. "Asia/Manila" or "UTC". */
export const isValidTimeZone = (zone: string): boolean => {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const partsInZone = (date: Date, timeZone: string): Parts => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
};

/** How far the zone's wall clock is ahead of UTC at this instant, in ms. */
const offsetMs = (date: Date, timeZone: string): number => {
  const p = partsInZone(date, timeZone);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
};

/** The instant local midnight starts the day that `date` falls on in `timeZone`. */
export const startOfDayInZone = (date: Date, timeZone: string): Date => {
  const p = partsInZone(date, timeZone);
  const midnightAsUtc = Date.UTC(p.year, p.month - 1, p.day);
  // Apply the offset, then re-check it at the result (it differs across a DST change).
  let t = midnightAsUtc - offsetMs(new Date(midnightAsUtc), timeZone);
  t = midnightAsUtc - offsetMs(new Date(t), timeZone);
  return new Date(t);
};

/** [start, end) of the site-local day containing `date`, as UTC instants. */
export const dayRangeInZone = (date: Date, timeZone: string): { start: Date; end: Date } => {
  const start = startOfDayInZone(date, timeZone);
  // 36 h later is always inside the next local day, even with a DST change.
  const end = startOfDayInZone(new Date(start.getTime() + 36 * 3600 * 1000), timeZone);
  return { start, end };
};
