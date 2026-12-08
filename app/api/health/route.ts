import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { listedShops } from '@/lib/publicShops';
import { todayIST } from '@/lib/time';

// Open this address (/api/health) when something looks wrong. It shows what the server can see,
// never any secret or personal data.
export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const out: Record<string, unknown> = {
    env: { NEXT_PUBLIC_SUPABASE_URL: !!url, NEXT_PUBLIC_SUPABASE_ANON_KEY: !!anon, SUPABASE_SERVICE_ROLE_KEY: !!service },
    serverTimeIST: todayIST(), problems: [] as string[],
  };
  const problems = out.problems as string[];
  if (!url || !anon) problems.push('Supabase URL or anon key is missing in Vercel → Settings → Environment Variables.');
  if (!service) problems.push('SUPABASE_SERVICE_ROLE_KEY is missing. The public Deals and Impact pages cannot load without it.');
  if (url && service) {
    try {
      const sb = createClient(url, service, { auth: { persistSession: false } });
      const shops = await listedShops(sb);
      const live = await sb.from('batches').select('id', { count: 'exact', head: true }).gt('quantity', 0).gte('expiry_date', todayIST());
      out.database = { reachable: true, publicShops: shops.length, itemsOnShelf: live.count ?? null };
      if (!shops.length) problems.push('No shop is public. Add a product, and check Settings → “Show my shop on the public pages”.');
      if (live.error) problems.push(`Could not read stock: ${live.error.message}`);
    } catch (e: any) {
      out.database = { reachable: false };
      problems.push(`Database error: ${String(e?.message ?? e)}. If it mentions a missing column, run supabase/migration-friendly.sql.`);
    }
  }
  out.ok = problems.length === 0;
  return NextResponse.json(out, { status: out.ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}
