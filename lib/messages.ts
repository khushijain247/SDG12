// Turns technical errors into sentences a shopkeeper can act on, in the language they picked.
import { tr } from './i18n';

/** True when the request never reached the server (wifi/data down). */
export function isNetworkError(e: unknown): boolean {
  const m = String((e as any)?.message ?? e ?? '').toLowerCase();
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out|offline/.test(m)
    || (typeof navigator !== 'undefined' && navigator.onLine === false && m !== '');
}

export function friendlyError(e: unknown): string {
  const raw = String((e as any)?.message ?? e ?? '').trim();
  const m = raw.toLowerCase();
  if (!raw) return tr('err.generic');
  if (isNetworkError(e)) return tr('err.offline');
  if (m.includes('invalid login credentials')) return tr('err.login');
  if (m.includes('email not confirmed')) return tr('err.confirm');
  if (m.includes('user already registered') || m.includes('already been registered')) return tr('err.exists');
  if (m.includes('password should be at least') || m.includes('weak password')) return tr('err.shortPw');
  if (m.includes('rate limit') || m.includes('too many requests') || m.includes('security purposes')) return tr('err.rate');
  if (m.includes('unable to validate email') || m.includes('invalid email')) return tr('err.badEmail');
  if (m.includes('same password') || m.includes('different from the old')) return tr('err.samePw');
  if (m.includes('only the store owner')) return tr('err.owner');
  const left = m.match(/only (\d+) left in stock/);
  if (left) return tr('err.left', { n: left[1] });
  if (m.includes('permission denied') || m.includes('row-level security') || m.includes('not authorized')) return tr('err.perm');
  if (m.includes('duplicate key') || m.includes('already exists')) return tr('err.dup');
  if (m.includes('jwt') || (m.includes('session') && m.includes('expired'))) return tr('err.session');
  if (m.includes('at least one owner')) return tr('err.lastOwner');
  if (m.includes('client_id') || m.includes('donation_partners') || m.includes('recipient')
    || (m.includes('column') && /phone|address|hours|lat|lng|listed/.test(m))) return tr('err.migrate');
  return tr('err.genericDetail', { detail: raw });
}
