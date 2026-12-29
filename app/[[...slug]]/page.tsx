/* The website itself. The server only checks the login and hands over the settings; private pages are drawn in the browser. */
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { families } from '../../lib/lists.ts';
import { App } from '../../ui/App.tsx';
import { brand, start } from '../../server/pages.ts';
const PAGES = new Set(['matches', 'interests', 'profile', 'chats', 'chat', 'search', 'results', 'kundali', 'criteria', 'edit', 'photos', 'family', 'notifs', 'plan', 'settings', 'help', 'stories', 'menu', 'register', 'forgot', 'join']);
type P = { params: Promise<{ slug?: string[] }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const [a] = (await params).slug || [], { name, community } = await brand(); return a === undefined ? { robots: { index: true, follow: true }, alternates: { canonical: '/' } } : a === 'register' ? { title: 'Register free', description: `Make a free profile on ${name}, for ${families(community)}.`, robots: { index: true, follow: true }, alternates: { canonical: '/register' } } : {}; }
export default async function Page({ params }: P) { const s = (await params).slug || []; if (s[0] === 'compare') redirect('/matches'); if (s[0] === 'meets') redirect('/chats'); /* these pages existed until 29 Dec 2026 */ if (s.length && !PAGES.has(s[0]) || s.length > 3) notFound(); return <App {...await start()} />; }
