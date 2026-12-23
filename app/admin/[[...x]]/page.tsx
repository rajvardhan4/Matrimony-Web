import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Admin } from '../../../ui/Admin.tsx';
import { isStaff, look } from '../../../server/pages.ts';
export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };
const PAGES = new Set(['setup', 'review', 'members', 'import', 'reports', 'pays', 'support', 'news', 'settings']);
export default async function Page({ params }: { params: Promise<{ x?: string[] }> }) { const x = (await params).x || []; if (x.length && !PAGES.has(x[0]) || x.length > 2) notFound(); const { cfg } = await look(); return <Admin cfg={cfg} staff={await isStaff()} setup={x[0] === 'setup'} />; }
