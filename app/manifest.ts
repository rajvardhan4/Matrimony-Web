import type { MetadataRoute } from 'next';
import { families } from '../lib/lists.ts';
import { brand } from '../server/pages.ts';
export const dynamic = 'force-dynamic';
export default async function manifest(): Promise<MetadataRoute.Manifest> { const { name, community } = await brand(); return { id: '/', name: `${name} matrimony`, short_name: name, description: `Matrimony for ${families(community)}`, start_url: '/', scope: '/', display: 'standalone', background_color: '#f4f1f7', theme_color: '#f4f1f7', icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] }; }
