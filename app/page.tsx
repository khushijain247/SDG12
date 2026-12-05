import Link from 'next/link';
import { Basket, Carrot, Leaf, Milk, Tomato } from '@/components/Art';

export default function Home() {
  return (
    <main className="min-h-dvh flex flex-col">
      <header className="max-w-5xl w-full mx-auto px-4 h-16 flex items-center gap-2">
        <Leaf className="w-7 h-7" /><span className="font-display text-xl">Save Food</span>
        <Link href="/stock" className="ml-auto btn-ghost">Staff sign in</Link>
      </header>

      <section className="max-w-5xl w-full mx-auto px-4 grid md:grid-cols-2 gap-8 items-center py-8 md:py-16 flex-1">
        <div>
          <p className="text-moss uppercase tracking-widest text-xs mb-3">For small grocers · SDG 12.3</p>
          <h1 className="text-4xl md:text-6xl leading-[1.05]">Sell food,<br />not waste.</h1>
          <p className="mt-4 text-lg text-bark/85 max-w-md">Scan stock, track expiry by batch, and let prices step down as dates get close, never above MRP and never below cost.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/stock" className="btn-primary px-6 py-3 text-base">Open my store</Link>
            <Link href="/deals" className="btn-ghost px-6 py-3 text-base">See today’s deals</Link>
          </div>
        </div>
        <div className="relative">
          <div className="absolute inset-6 rounded-full bg-sand/70 blur-2xl" />
          <Basket className="relative w-full max-w-xs md:max-w-md mx-auto" />
        </div>
      </section>

      <section className="bg-cream border-t border-sand">
        <div className="max-w-5xl mx-auto px-4 py-10 grid sm:grid-cols-3 gap-6">
          {[
            { art: <Carrot className="w-10 h-10" />, t: 'Scan in seconds', d: 'Phone camera barcode scan, with a quick check of the expiry date.' },
            { art: <Milk className="w-10 h-10" />, t: 'Fair markdowns', d: 'A simple rule per category. You stay in control with overrides.' },
            { art: <Tomato className="w-10 h-10" />, t: 'See your impact', d: 'Kilograms saved, money recovered and CO₂e avoided.' },
          ].map((f) => (
            <div key={f.t} className="flex gap-3">
              {f.art}
              <div><h3 className="text-lg">{f.t}</h3><p className="text-sm text-bark/80">{f.d}</p></div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
