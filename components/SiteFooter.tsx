import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="no-print border-t border-sand bg-cream mt-10">
      <div className="max-w-5xl mx-auto px-4 py-6 flex flex-wrap gap-x-6 gap-y-2 text-sm text-bark items-center">
        <span className="font-display text-base">Save Food</span>
        <Link href="/deals" className="underline">Today’s deals</Link>
        <Link href="/impact" className="underline">Our impact</Link>
        <Link href="/help" className="underline">Help</Link>
        <Link href="/stock" className="underline">Staff sign in</Link>
        <span className="text-xs text-bark/70 sm:ml-auto">Helping shops sell food before it expires. SDG 12.3.</span>
      </div>
    </footer>
  );
}
