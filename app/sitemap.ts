import type { MetadataRoute } from 'next';
import { openCodes, SITE_URL } from '../server/pages.ts';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { return ['', '/register', '/legal/terms', '/legal/privacy', '/legal/refund', ...(await openCodes()).map(c => '/p/' + c)].map(u => ({ url: SITE_URL + (u || '/') })); }
