import Link from 'next/link';
import { Basket, Carrot, Milk, Tomato } from '@/components/Art';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import LiveNumbers from '@/components/LiveNumbers';

const FAQ = [
  { q: 'Do I need special equipment?', a: 'No. A normal phone with a camera is enough. You can also type products in by hand if there is no barcode.' },
  { q: 'Will the app change prices without asking me?', a: 'The app works out a fair lower price as the expiry date gets close, and you update the shelf label. You choose the rules, and you can set any price by hand. Prices never go above the printed price (MRP) or below what you paid.' },
  { q: 'What if my internet stops working?', a: 'You can keep recording sales. They are saved on your phone and uploaded automatically when the internet is back.' },
  { q: 'I tapped “Sold” by mistake. Can I fix it?', a: 'Yes. Right after you record a sale, an Undo button appears for a few seconds. The items go back on your shelf.' },
  { q: 'Can my staff use it too?', a: 'Yes. The owner adds their email in Settings → Team, and they create an account with that email. Staff can add stock and record sales. Only the owner can change price rules.' },
  { q: 'What does it cost?', a: 'This is a prototype for small grocers. Ask the shop that shared it with you.' },
];

export default function Home() {
  return (
    <main className="min-h-dvh flex flex-col">
      <SiteNav />

      <section className="max-w-5xl w-full mx-auto px-4 grid md:grid-cols-2 gap-8 items-center py-8 md:py-14">
        <div>
          <p className="text-moss uppercase tracking-widest text-xs mb-3">For small grocers · less food wasted</p>
          <h1 className="text-4xl md:text-6xl leading-[1.05]">Sell food,<br />not waste.</h1>
          <p className="mt-4 text-lg text-bark/85 max-w-md">Add your stock with your phone camera. The app watches the expiry dates and tells you when to lower the price, so food gets sold instead of thrown away.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/stock" className="btn-primary px-6 py-3 text-base">Shop owner or staff: sign in</Link>
            <Link href="/deals" className="btn-ghost px-6 py-3 text-base">Looking for a deal?</Link>
          </div>
        </div>
        <div className="relative">
          <div className="absolute inset-6 rounded-full bg-sand/70 blur-2xl" />
          <Basket className="relative w-full max-w-xs md:max-w-md mx-auto" />
        </div>
      </section>

      <section id="how" className="bg-cream border-t border-sand scroll-mt-14">
        <div className="max-w-5xl mx-auto px-4 py-10">
          <h2 className="text-2xl mb-5">How it works</h2>
          <div className="grid sm:grid-cols-3 gap-6">
            {[
              { art: <Carrot className="w-10 h-10" />, n: '1', t: 'Add your stock', d: 'Scan the barcode with your phone and check the expiry date. It takes about a minute.' },
              { art: <Milk className="w-10 h-10" />, n: '2', t: 'Prices drop on their own', d: 'As a date gets close, the app suggests a lower price. You stay in control and can set any price yourself.' },
              { art: <Tomato className="w-10 h-10" />, n: '3', t: 'See what you saved', d: 'Items sold, kilograms of food saved and money earned back, all counted for you.' },
            ].map((f) => (
              <div key={f.t} className="flex gap-3">
                {f.art}
                <div><h3 className="text-lg"><span className="text-moss">{f.n}.</span> {f.t}</h3><p className="text-sm text-bark/80">{f.d}</p></div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm"><Link href="/help" className="underline">Read the full step-by-step guide</Link></p>
        </div>
      </section>

      <LiveNumbers />

      <section className="max-w-3xl w-full mx-auto px-4 py-8" aria-label="Common questions">
        <h2 className="text-2xl mb-3">Common questions</h2>
        <div className="space-y-2">
          {FAQ.map((f) => (
            <details key={f.q} className="card !p-4 group">
              <summary className="cursor-pointer font-medium list-none flex justify-between gap-3">{f.q}<span className="text-bark/60 group-open:rotate-45 transition">+</span></summary>
              <p className="text-sm text-bark/85 mt-2">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="flex-1" />
      <SiteFooter />
    </main>
  );
}
