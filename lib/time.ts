// Indian Standard Time helpers. Expiry dates are calendar dates in IST,
// so "today" must not come from toISOString() (that is UTC and is wrong 00:00–05:30 IST).
export const IST = 'Asia/Kolkata';

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IST, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Format a YYYY-MM-DD date without shifting the day across time zones. */
export function fmtDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }): string {
  return new Date(`${iso}T12:00:00+05:30`).toLocaleDateString('en-IN', { ...opts, timeZone: IST });
}
