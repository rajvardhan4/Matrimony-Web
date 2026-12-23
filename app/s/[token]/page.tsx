/* A private link that a family shared: works for 30 days, never shows a phone number, and is kept out of search engines. */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicApp } from '../../../ui/App.tsx';
import { publicProfile } from '../../../server/pages.ts';
export const metadata: Metadata = { title: 'Shared profile', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ params }: { params: Promise<{ token: string }> }) { const d = await publicProfile('s', (await params).token); if (!d) notFound(); return <PublicApp {...d} />; }
