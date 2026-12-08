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

/** Start of today / this week (Monday) / this month in IST, as an instant. null = all time. */
export function periodStartIST(p: 'today' | 'week' | 'month' | 'all', now: Date = new Date()): Date | null {
  if (p === 'all') return null;
  const [y, m, d] = todayIST(now).split('-').map(Number);
  let day = d;
  if (p === 'month') day = 1;
  if (p === 'week') day = d - ((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7);
  return new Date(Date.UTC(y, m - 1, day) - 5.5 * 3600_000); // IST midnight = 18:30 UTC the day before
}

/** The IST calendar day (YYYY-MM-DD) of an instant. */
export const dayIST = (iso: string): string => todayIST(new Date(iso));
