# Save Food: expiry-based dynamic pricing for small grocers
A Next.js and Supabase web app that works on phones and laptops. It covers core modules A–D of the spec: product in
take, inventory and expiry tracking, the dynamic pricing engine and the SDG 12 impact module, plus a public "Save f
ood deals" page.
## 1. Supabase (5 min)
1. Create a project at https://supabase.com (Region: Mumbai).
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
*Already set up before?* Run `supabase/migration-realtime.sql` (realtime + oversell guard) and then `supabase/mi
gration-friendly.sql` once each. The second one switches on **Undo**, safe offline sales and the shop contact detai
ls. Until it is run, the app still works but shows an owner-only reminder bar and hides Undo.
3. **Authentication → Providers → Email**: optionally turn off "Confirm email" for quicker testing.
**Authentication → URL Configuration**: set *Site URL* to your Vercel address and add `https://<your-site>/reset
-password` under *Redirect URLs*. Without this, the "Forgot password?" link in the email will not bring people back
to the app.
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
4. Open the site and choose **Open my store** → **Create account**. The first account becomes the **owner** and the
store is created with the spec's default category parameters.
5. **Settings**: set the shop name, phone, address and opening hours (shown to customers on the deals page), check
the price rules for each food type, and invite staff by email.
Vercel serves the site over HTTPS, which the phone camera needs. On a phone, use "Add to Home Screen" to install it
like an app.
## Run locally
```bash
cp .env.example .env.local # fill in values
npm install
npm run dev # http://localhost:3000
npm test # pricing / GS1 / OCR / impact / friendly-message / offline-helper tests
```
## What's in it
| Page | Spec module |
|---|---|
| `/scan` | **A**: camera scan (BarcodeDetector → ZXing fallback), catalogue → Open Food Facts → manual lookup, GS1
DataMatrix/GS1-128 expiry and lot parsing, OCR of the printed date (Tesseract.js), a confirmation step that shows d
ays left, re-stock of known products, CSV import, photo |
| `/stock` | **B**: Fresh/Watch/Markdown/Critical/Expired status, soonest-first list, status and category filters,
alerts, one-tap sold/donated/damaged/discarded logging |
| `/prices` | **C**: live rule prices, guardrails (MRP ceiling, floor, ₹0.5 rounding, d_max cap), owner override wi
th logged reason, salvage floor, price history, printable shelf list |
| `/report` (staff) | **D**: R, R_adj, W, M, E for today/week/month/all time, rescued vs wasted by category, wastag
e rate, monthly CSV report showing p_full, the EF source and the UNEP reference |
| `/`, `/deals`, `/impact` | Public pages, no login needed, with a navigation bar. `/impact` shows the aggregated i
mpact numbers (no individual sales or costs). `/deals` is the public "Save food deals" page (prices computed on the
server, so costs are never exposed) |
| `/settings` | Plain-language price rules per food type with a live ₹100 example, shop contact details, impact-rep
ort assumptions, staff invites with a copyable invite message |
| `/help` | Public step-by-step guide, label meanings and common questions (also reachable from the header "How thi
s works" button) |
| `/reset-password` | Where the "Forgot password?" email link lands |
**Pricing** (`lib/pricing.ts`) implements the spec formula, including the optional stock-pressure and fresher-batch
rules. It reproduces the worked example: ₹43 at 36 h and ₹38 (floor) at 12 h. Prices are computed live from the for
mula, so they are always current with no cron job. A `price_events` row is written whenever a batch's price change
s. Expired batches never show a price.
**Security**: Row Level Security keeps every row scoped to the user's store (`store_id` on every table). Only the o
wner can change the pricing formula (category settings, `p_full`, emission factors) and override prices; this is en
forced in the database, not just on the page. Only invited emails get staff access.
## Real-time updates
- **Signed-in app**: subscribes to Supabase Realtime for products, batches, sales/adjustments and settings. A sale,
scan or price change on one phone shows up on every other open device within about a second. The header shows a gre
en **Live** dot; if the connection drops it shows **Syncing** and polls every 30 s until it reconnects. Prices and
statuses also re-compute every minute.
- **Public deals page** (`/deals`): refreshes itself every 30 s and when the tab regains focus. It can't use Realti
me because those tables are private, so it polls the server instead.
## Made easier to use (v0.2)
- **Plain words everywhere**: Settings, Prices and Add stock no longer use `T`, `d_max`, `k`, `δ`, `override` or `salvage floor`. Errors are translated into sentences (`lib/messages.ts`).
- **Sign-in**: forgot password, reset page, show/hide password, clear messages, and a "not added to a store yet" sc
reen that tells staff exactly what to do.
- **Undo**: after any sale, donation, damage or discard a message with an **Undo** button stays for about 9 second
s. Undo deletes the record and the database puts the items back (`restore_adjustment` trigger).
- **Offline sales**: if the internet is down, sales are saved on the phone, taken off the shelf count straight away
and uploaded automatically (`lib/offline.ts`). Each sale has its own id, so it can never be counted twice. A yellow
bar shows what is waiting. Adding new products still needs internet.
- **Public pages**: richer home page with live numbers and FAQ, a Help page, a footer, and shop contact buttons (ca
ll, WhatsApp, directions) on the deals page.
## v3 additions
- **Hindi / Kannada** labels (`lib/i18n.tsx`): language picker in both top bars, remembered per device. Add more te
xt by adding a key in the three tables.
- **Donations** (`/donations`): NGO / food-bank contact list (call, WhatsApp, email, directions, map), "find nearb
y" centres from OpenStreetMap, and a log of what was donated and to whom. Choosing a recipient is part of the Donat
ed button on the Stock page.
- **Shop location** (Settings → Shop location): map on the public deals page and distance sorting of donation conta
cts.
- **Co-owners and staff list** (Settings → Team): several owners per shop, names + emails, promote / demote / remov
e. Optional separate shops per owner (`platform_settings.allow_new_shops`), chosen on the public pages with `?shop=
`.
- **Impact graphs**: daily / monthly trend and a category chart that shows every food type with activity.
- **Prices filters**: search, food type, status, minimum discount and sorting.
- **Expiry from photo**: several image passes, more date formats, "best before N months from packing".
- Database: run `supabase/migration-v3.sql` once (safe to repeat). Fresh install: `schema.sql`, then `migration-v3.
sql`.
## Not yet built
Daily sales reminder. The schema already includes `store_id` on every record for multi-store use.