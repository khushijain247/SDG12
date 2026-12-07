import './globals.css';
import type { Metadata, Viewport } from 'next';
import { LangProvider } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'Save Food',
  description: 'Expiry-based pricing for small grocers. Sell food, not waste.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#5F6F3A',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}