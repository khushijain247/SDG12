// Which shops are visible on the public pages. Works on databases that have not been updated yet.
import type { SupabaseClient } from '@supabase/supabase-js';

export type ShopRow = {
  id: string; name: string; city: string | null; phone: string; address: string; hours: string;
  lat: number | null; lng: number | null;
};

export async function listedShops(sb: SupabaseClient): Promise<ShopRow[]> {
  let r: any = await sb.from('stores').select('id,name,city,phone,address,hours,lat,lng,listed').order('created_at');
  if (r.error) r = await sb.from('stores').select('id,name,city,phone,address,hours').order('created_at');
  if (r.error) r = await sb.from('stores').select('id,name,city').order('created_at');
  if (r.error) throw new Error(r.error.message);
  return (r.data ?? [])
    .filter((s: any) => s.listed !== false)
    .map((s: any) => ({
      id: s.id, name: s.name, city: s.city ?? null, phone: s.phone ?? '', address: s.address ?? '', hours: s.hours ?? '',
      lat: s.lat == null ? null : Number(s.lat), lng: s.lng == null ? null : Number(s.lng),
    }));
}

export const serviceClientEnv = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY,
});
