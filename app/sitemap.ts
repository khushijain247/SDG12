import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://sdg-12-ten.vercel.app';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/deals', '/impact', '/help'].map((p) => ({ url: `${SITE}${p}`, changeFrequency: p === '/deals' ? 'hourly' : 'daily', priority: p === '' ? 1 : 0.7 }));
}
