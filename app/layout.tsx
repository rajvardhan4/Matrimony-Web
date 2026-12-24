import '@fontsource-variable/figtree/wght.css';
import '@fontsource/mukta/devanagari-400.css';
import '@fontsource/mukta/devanagari-500.css';
import '@fontsource/mukta/devanagari-600.css';
import '@fontsource/mukta/devanagari-700.css';
import './design.css';
import './extra.css';
import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { families } from '../lib/lists.ts';
import { brand, lang, SITE_URL } from '../server/pages.ts';
export async function generateMetadata(): Promise<Metadata> {
  const { name, community } = await brand(), description = `${name}: matrimony for ${families(community)}. Bride, groom and parents use one profile together, and everyone can see who is writing.`;
  return { metadataBase: new URL(SITE_URL), title: { default: `${name} | ${community ? community + ' matrimony' : 'Matrimony for every community'}`, template: `%s | ${name}` }, description, applicationName: name, icons: { icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192' }], apple: '/icons/apple.png' }, appleWebApp: { capable: true, title: name, statusBarStyle: 'default' }, formatDetection: { telephone: false }, openGraph: { siteName: name, type: 'website', title: `${name} | ${community ? community + ' matrimony' : 'Matrimony for every community'}`, description, images: ['/icons/share.png'] }, robots: { index: false, follow: false } };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f4f1f7', colorScheme: 'light' };
// Browser extensions such as Grammarly add their own attributes to <html> and <body>. That is harmless, so it is not reported. Everything inside is still checked.
export default async function Root({ children }: { children: ReactNode }) { await connection(); return <html lang={await lang()} suppressHydrationWarning><body suppressHydrationWarning><div id="shell">{children}</div></body></html>; }
