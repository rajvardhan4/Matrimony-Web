import type { MetadataRoute } from 'next';
import { SITE_URL, TEST_MODE } from '../server/pages.ts';
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots { return TEST_MODE ? { rules: { userAgent: '*', disallow: '/' } } : { rules: { userAgent: '*', allow: ['/$', '/register', '/p/', '/legal/', '/icons/', '/_next/static/'], disallow: '/' }, sitemap: SITE_URL + '/sitemap.xml' }; }
