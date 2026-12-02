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
