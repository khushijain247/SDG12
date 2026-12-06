import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';

export const metadata = { title: 'Help · Save Food' };

const STEPS = [
  { t: 'Create your account', d: 'Tap “Shop owner or staff: sign in”, then “New here? Create an account”. The first account created becomes the store owner.' },
  { t: 'Add your first product', d: 'Tap “Add new stock”, then “Scan the barcode” and point your phone at the pack. No barcode? Tap “Type it in”.' },
  { t: 'Check the expiry date', d: 'Pick the date printed on the pack, or tap “Read from photo”. Check it twice: everything else depends on this date.' },
  { t: 'Save', d: 'Prices drop on their own as the date gets close. You don’t need to do anything else.' },
  { t: 'Check the Today page every morning', d: 'It lists what has expired, what expires today and which price labels to change.' },
  { t: 'Record what happens', d: 'Tap an item and choose Sold, Donated, Damaged or Thrown away. Made a mistake? Tap Undo right away.' },
];

const QA = [
  { q: 'How are prices worked out?', a: 'Each type of food has a “start discounting” time (for example 3 days before expiry for milk) and a biggest discount (for example 40%). The closer the date, the bigger the discount. The price never goes above the printed price (MRP), and never below what you paid, unless you choose a lower limit yourself. Owners can change all of this in Settings.' },
  { q: 'Example', a: 'A ₹100 packet that starts discounting 3 days before expiry, with a biggest discount of 40%: it stays at ₹100 until 3 days are left, then drops a little each day. On the last day it may sell for around ₹60 to ₹70. Settings shows a live example for each food type.' },
  { q: 'I tapped “Sold” on the wrong item', a: 'Tap Undo in the dark message that appears at the bottom of the screen for a few seconds. If you missed it, add the items back with “Add new stock”.' },
  { q: 'My internet stopped', a: 'Keep working. Sales are saved on your phone, and a yellow bar tells you. They upload by themselves when the internet is back. Adding new products needs internet.' },
  { q: 'I forgot my password', a: 'On the sign-in page tap “Forgot password?”, type your email and open the link we send you. Check spam if you don’t see it.' },
  { q: 'It says “not added to a store yet”', a: 'You created an account before the owner invited you. Send your email to the owner. They add it in Settings → Team. Then tap “Check again”.' },
  { q: 'How do I invite staff?', a: 'Owner: open Settings → Team, type the staff member’s email and tap Invite. Tap “Copy invite message” and send it by WhatsApp or SMS.' },
  { q: 'How do I show customers my deals?', a: 'Share the “Today’s deals” page link. It updates by itself. Add your phone number, address and opening hours in Settings so customers can reach you.' },
  { q: 'Which foods can I add?', a: 'Dairy, bakery, fresh produce, packaged snacks, beverages, dry staples and canned goods. Medicines, cosmetics, raw meat and fish, and baby food are not supported.' },
];

export default function Help() {
  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />
      <header className="bg-olive text-cream">
        <div className="max-w-3xl mx-auto px-4 py-8">
          <h1 className="text-3xl md:text-4xl">How Save Food works</h1>
          <p className="opacity-90 mt-1">Everything you need, in plain words.</p>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 py-6 space-y-8">
        <section>
          <h2 className="text-xl mb-3">Getting started</h2>
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li key={s.t} className="card !p-4 flex gap-3">
                <span className="w-8 h-8 shrink-0 rounded-full bg-olive text-cream grid place-items-center font-medium">{i + 1}</span>
                <div><div className="font-medium">{s.t}</div><div className="text-sm text-bark/80">{s.d}</div></div>
              </li>
            ))}
          </ol>
          <div className="mt-4"><Link href="/stock" className="btn-primary">Open my store</Link></div>
        </section>

        <section>
          <h2 className="text-xl mb-3">What the labels mean</h2>
          <div className="card !p-4 text-sm space-y-2">
            <p><span className="chip bg-sage/30 text-olive mr-2">Fresh</span>Plenty of time left. Full price.</p>
            <p><span className="chip bg-mustard/25 text-[#8a6417] mr-2">Expiring soon</span>The price will drop soon.</p>
            <p><span className="chip bg-clay/15 text-clay mr-2">Discounted</span>The price has dropped. Update the shelf label.</p>
            <p><span className="chip bg-rust text-cream mr-2">Last day</span>Sell today at the lower price, or donate.</p>
            <p><span className="chip bg-bark/15 text-bark mr-2">Expired</span>Take it off the shelf. It can’t be sold.</p>
          </div>
        </section>

        <section>
          <h2 className="text-xl mb-3">Questions</h2>
          <div className="space-y-2">
            {QA.map((f) => (
              <details key={f.q} className="card !p-4 group">
                <summary className="cursor-pointer font-medium list-none flex justify-between gap-3">{f.q}<span className="text-bark/60 group-open:rotate-45 transition">+</span></summary>
                <p className="text-sm text-bark/85 mt-2">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
      <div className="flex-1" />
      <SiteFooter />
    </main>
  );
}
