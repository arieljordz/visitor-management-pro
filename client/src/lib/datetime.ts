// lib/datetime.ts
// The API stores and returns UTC. People see and type times in the site's zone,
// which may differ from the browser's, so conversions go through Intl with an
// explicit timeZone instead of the browser's local time.

type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const partsIn = (date: Date, timeZone: string): Parts => {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const get = (type: string) => Number(fmt.formatToParts(date).find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
};

/** Milliseconds the zone is ahead of UTC at that instant (e.g. +8 h for Asia/Manila). */
const offsetMs = (date: Date, timeZone: string) => {
  const p = partsIn(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** UTC ISO string → "YYYY-MM-DDTHH:mm" for an <input type="datetime-local"> in the site zone. */
export const toZonedInputValue = (iso: string | Date, timeZone: string): string => {
  const p = partsIn(new Date(iso), timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
};

/**
 * "YYYY-MM-DDTHH:mm" typed in the site zone → UTC ISO string.
 * Guesses with the offset at that wall time, then corrects once, which handles
 * daylight-saving zones; a time that doesn't exist (spring-forward gap) moves forward.
 */
export const zonedInputToUtcIso = (value: string, timeZone: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) throw new Error(`Invalid date-time: ${value}`);
  const [, y, mo, d, h, mi] = m.map(Number);
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wallAsUtc - offsetMs(new Date(wallAsUtc), timeZone);
  guess = wallAsUtc - offsetMs(new Date(guess), timeZone);
  return new Date(guess).toISOString();
};

/** "Dec 12, 2026, 9:30 AM" in the site zone. */
export const formatDateTime = (iso: string | Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/** "Dec 12, 2026" in the site zone. */
export const formatDateInZone = (iso: string | Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "short", day: "2-digit" }).format(new Date(iso));

/** The zone's abbreviation or offset at that instant, e.g. "GMT+8". */
export const zoneLabel = (timeZone: string, at: Date = new Date()): string =>
  new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName")?.value ?? timeZone;

/** IANA zones the browser knows, for pickers (a short fallback on old browsers). */
export const listTimeZones = (): string[] => {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] };
  const zones = intl.supportedValuesOf?.("timeZone") ?? ["UTC", "Asia/Manila", "Asia/Singapore", "Europe/London", "America/New_York"];
  return zones.includes("UTC") ? zones : ["UTC", ...zones];
};

/** "2026-12-03": the calendar date at that instant in the site zone. */
export const localDateKey = (at: string | Date, timeZone: string): string => toZonedInputValue(at, timeZone).slice(0, 10);

/** "2026-12-03" + n days, as plain calendar arithmetic (no zone involved). */
export const addDays = (dateKey: string, days: number): string => {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};
