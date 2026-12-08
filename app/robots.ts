import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://sdg-12-ten.vercel.app';

// Public pages can be found by search engines. The shop's working screens and the API cannot.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/stock', '/scan', '/prices', '/donate', '/report', '/settings', '/reset-password'] }],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
