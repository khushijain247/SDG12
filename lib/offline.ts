// Sales recorded while the shop's internet is down are kept on the phone and uploaded later.
// Each sale has its own id (client_id), so uploading twice can never count it twice.
import type { SupabaseClient } from '@supabase/supabase-js';
import { isNetworkError } from './messages';
export type Reason = 'sold' | 'donated' | 'damaged' | 'discarded';
export type Adjustment = {
client_id: string; batch_id: string; quantity: number; reason: Reason;
unit_price: number | null; discount: number; label: string; at: string;
partner_id?: string | null; recipient_name?: string | null; recipient_note?: string | null;
};
const KEY = 'savefood-offline-queue-v1';
export const newId = () =>
(typeof crypto !== 'undefined' && 'randomUUID' in crypto)
? crypto.randomUUID()
: 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return(c === 'x' ? r : (r & 3) | 8).toString(16); });
export function loadQueue(): Adjustment[] {
try {
const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
const q = raw ? JSON.parse(raw) : [];
return Array.isArray(q) ? q : [];
} catch { return []; }
}
export function saveQueue(q: Adjustment[]) {
try { localStorage.setItem(KEY, JSON.stringify(q)); } catch { /* storage full or blocked: nothing we can do */ }
}
export type FlushResult = { sent: number; rejected: { label: string; why: string }[]; stillWaiting: number };
/** Try to upload everything waiting. Stops quietly if the internet is still down. */
export async function flushQueue(sb: SupabaseClient): Promise<FlushResult> {
let q = loadQueue();
const out: FlushResult = { sent: 0, rejected: [], stillWaiting: q.length };
for (const a of [...q]) {
const base = {
batch_id: a.batch_id, quantity: a.quantity, reason: a.reason,
unit_price: a.unit_price, discount: a.discount, client_id: a.client_id,
};
const who = a.reason === 'donated' && (a.partner_id || a.recipient_name || a.recipient_note)
? { donation_partner_id: a.partner_id || null, recipient_name: a.recipient_name || null, recipient_note: a.recipient_note || null } : {};
let { error } = await sb.from('stock_adjustments').insert({ ...base, ...who });
if (error && /donation_partner_id|recipient_/i.test(error.message)) ({ error } = await sb.from('stock_adjustments').insert(base));
if (error && isNetworkError(error)) break; // still offline: keep the rest for later
// success, or already uploaded earlier (duplicate id) → done with this one
if (!error || (error as any).code === '23505') out.sent++;
else out.rejected.push({ label: a.label, why: error.message }); // server said no (e.g. nothing left): don't retry forever
q = q.filter((x) => x.client_id !== a.client_id);
saveQueue(q);
}
out.stillWaiting = q.length;
return out;
}
/** Items already promised to sales that are waiting to upload, per batch. */
export function pendingByBatch(q: Adjustment[]): Map<string, number> {
const m = new Map<string, number>();
for (const a of q) m.set(a.batch_id, (m.get(a.batch_id) ?? 0) + a.quantity);
return m;
}
