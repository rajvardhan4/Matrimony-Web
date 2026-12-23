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
import { brand, lang, SITE_URL } from '../server/pages.ts';
export async function generateMetadata(): Promise<Metadata> {
  const { name, community } = await brand(), description = `${name}: matrimony for ${community} families. Bride, groom and parents use one profile together, and everyone can see who is writing.`;
  return { metadataBase: new URL(SITE_URL), title: { default: `${name} | ${community} matrimony`, template: `%s | ${name}` }, description, applicationName: name, icons: { icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192' }], apple: '/icons/apple.png' }, appleWebApp: { capable: true, title: name, statusBarStyle: 'default' }, formatDetection: { telephone: false }, openGraph: { siteName: name, type: 'website', title: `${name} | ${community} matrimony`, description, images: ['/icons/share.png'] }, robots: { index: false, follow: false } };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f4f1f7', colorScheme: 'light' };
export default async function Root({ children }: { children: ReactNode }) { await connection(); return <html lang={await lang()}><body><div id="shell">{children}</div></body></html>; }
