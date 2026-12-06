# Save Food: expiry-based dynamic pricing for small grocers

A Next.js and Supabase web app that works on phones and laptops. It covers core modules A–D of the spec: product intake, inventory and expiry tracking, the dynamic pricing engine and the SDG 12 impact module, plus a public "Save food deals" page.

## 1. Supabase (5 min)
1. Create a project at https://supabase.com (Region: Mumbai).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
   *Already set up before the realtime update?* Run `supabase/migration-realtime.sql` once instead. It turns on realtime for the store tables and adds an oversell guard.
3. **Authentication → Providers → Email**: optionally turn off "Confirm email" for quicker testing.
4. **Project Settings → API**: copy the **Project URL**, the **anon** key and the **service_role** key.

## 2. GitHub
```bash
cd savefood
git init && git add . && git commit -m "Save Food prototype"
git branch -M main
git remote add origin https://github.com/<you>/savefood.git
git push -u origin main
```

## 3. Vercel
1. https://vercel.com/new → Import the `savefood` repo (Framework: Next.js, auto-detected).
2. Add **Environment Variables**:
   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key (server only) |
3. **Deploy**. Every push to `main` redeploys.
4. Open the site and choose **Open my store** → **Create account**. The first account becomes the **owner** and the store is created with the spec's default category parameters.
5. **Settings**: set the store name, emission factors and their source, and `p_full`, and invite staff by email.

Vercel serves the site over HTTPS, which the phone camera needs. On a phone, use "Add to Home Screen" to install it like an app.

## Run locally
```bash
cp .env.example .env.local   # fill in values
npm install
npm run dev                  # http://localhost:3000
npm test                     # pricing / GS1 / OCR / impact tests
```

## What's in it
| Page | Spec module |
|---|---|
| `/scan` | **A**: camera scan (BarcodeDetector → ZXing fallback), catalogue → Open Food Facts → manual lookup, GS1 DataMatrix/GS1-128 expiry and lot parsing, OCR of the printed date (Tesseract.js), a confirmation step that shows days left, re-stock of known products, CSV import, photo |
| `/stock` | **B**: Fresh/Watch/Markdown/Critical/Expired status, soonest-first list, status and category filters, alerts, one-tap sold/donated/damaged/discarded logging |
| `/prices` | **C**: live rule prices, guardrails (MRP ceiling, floor, ₹0.5 rounding, d_max cap), owner override with logged reason, salvage floor, price history, printable shelf list |
| `/report` (staff) | **D**: R, R_adj, W, M, E for today/week/month/all time, rescued vs wasted by category, wastage rate, monthly CSV report showing p_full, the EF source and the UNEP reference |
| `/`, `/deals`, `/impact` | Public pages, no login needed, with a navigation bar. `/impact` shows the aggregated impact numbers (no individual sales or costs). `/deals` is the public "Save food deals" page (prices computed on the server, so costs are never exposed) |
| `/settings` | Category T/d_max/k/δ/EF, p_full, EF source, staff invites |

**Pricing** (`lib/pricing.ts`) implements the spec formula, including the optional stock-pressure and fresher-batch rules. It reproduces the worked example: ₹43 at 36 h and ₹38 (floor) at 12 h. Prices are computed live from the formula, so they are always current with no cron job. A `price_events` row is written whenever a batch's price changes. Expired batches never show a price.

**Security**: Row Level Security keeps every row scoped to the user's store (`store_id` on every table). Only the owner can change the pricing formula (category settings, `p_full`, emission factors) and override prices; this is enforced in the database, not just on the page. Only invited emails get staff access.

## Real-time updates
- **Signed-in app**: subscribes to Supabase Realtime for products, batches, sales/adjustments and settings. A sale, scan or price change on one phone shows up on every other open device within about a second. The header shows a green **Live** dot; if the connection drops it shows **Syncing** and polls every 30 s until it reconnects. Prices and statuses also re-compute every minute.
- **Public deals page** (`/deals`): refreshes itself every 30 s and when the tab regains focus. It can't use Realtime because those tables are private, so it polls the server instead.

## Not yet built (modules E–F)
Donation recipient log, offline queue/sync, daily sales reminder. The schema already includes `store_id` on every record for multi-store use.
