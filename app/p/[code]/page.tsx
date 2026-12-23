/* The short public page of families who allowed search engines to show their profile. */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicApp } from '../../../ui/App.tsx';
import { publicProfile } from '../../../server/pages.ts';
type P = { params: Promise<{ code: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const c = (await params).code.toUpperCase(); return { title: c, robots: { index: true, follow: true }, alternates: { canonical: '/p/' + c } }; }
export default async function Page({ params }: P) { const d = await publicProfile('p', (await params).code); if (!d) notFound(); return <PublicApp {...d} />; }
