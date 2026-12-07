// Turns technical errors into sentences a shopkeeper can act on.

/** True when the request never reached the server (wifi/data down). */
export function isNetworkError(e: unknown): boolean {
  const m = String((e as any)?.message ?? e ?? '').toLowerCase();
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out|offline/.test(m)
    || (typeof navigator !== 'undefined' && navigator.onLine === false && m !== '');
}

export function friendlyError(e: unknown): string {
  const raw = String((e as any)?.message ?? e ?? '').trim();
  const m = raw.toLowerCase();
  if (!raw) return 'Something went wrong. Please try again.';
  if (isNetworkError(e)) return 'No internet connection. Check your wifi or mobile data and try again.';
  if (m.includes('invalid login credentials')) return 'That email and password don’t match. Check both and try again, or tap “Forgot password?”.';
  if (m.includes('email not confirmed')) return 'Please confirm your email first. Open the message we sent you (check spam too), then sign in.';
  if (m.includes('user already registered') || m.includes('already been registered')) return 'This email already has an account. Tap “Sign in” instead.';
  if (m.includes('password should be at least') || m.includes('weak password')) return 'Choose a longer password (at least 6 characters).';
  if (m.includes('rate limit') || m.includes('too many requests') || m.includes('security purposes')) return 'Too many tries. Please wait a minute and try again.';
  if (m.includes('unable to validate email') || m.includes('invalid email')) return 'That email address doesn’t look right. Please check it.';
  if (m.includes('same password') || m.includes('different from the old')) return 'Choose a password you haven’t used before.';
  if (m.includes('only the store owner')) return 'Only the store owner can do this.';
  if (m.includes('only') && m.includes('left in stock')) return raw.replace(/\.?\s*Another device may have just updated it\.?/i, '') + '. Someone else may have just sold some.';
  if (m.includes('permission denied') || m.includes('row-level security') || m.includes('not authorized')) return 'You don’t have permission to do this. Ask the store owner.';
  if (m.includes('duplicate key') || m.includes('already exists')) return 'This is already saved.';
  if (m.includes('jwt') || m.includes('session') && m.includes('expired')) return 'You were signed out. Please sign in again.';
  if (m.includes('client_id') || m.includes('column') && (m.includes('phone') || m.includes('address') || m.includes('hours'))) {
    return 'The database needs a one-time update. Ask whoever set up the app to run supabase/migration-friendly.sql.';
  }
  return `Something went wrong. Please try again. (${raw})`;
}
