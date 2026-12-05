import Link from 'next/link';
import SiteNav from '@/components/SiteNav';
import { Basket } from '@/components/Art';

export default function NotFound() {
  return (
    <main className="min-h-dvh">
      <SiteNav />
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <Basket className="w-40 mx-auto mb-4" />
        <h1 className="text-3xl mb-2">Page not found</h1>
        <p className="text-bark/80 mb-6">That page doesn’t exist, or it moved.</p>
        <div className="flex justify-center gap-3">
          <Link href="/" className="btn-primary">Go home</Link>
          <Link href="/deals" className="btn-ghost">See today’s deals</Link>
        </div>
      </div>
    </main>
  );
}
