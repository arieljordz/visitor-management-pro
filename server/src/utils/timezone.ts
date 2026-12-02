// utils/timezone.ts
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
