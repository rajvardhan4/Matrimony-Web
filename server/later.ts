/* Work that goes on after the answer was sent: SMS and browser notifications. Vercel stops a function when the answer is out, unless it is told to wait. Elsewhere this changes nothing. */
import { waitUntil } from '@vercel/functions';
export const later = (p: Promise<unknown>, what: string) => { const q = p.catch(e => console.error(what, (e as Error).message)); waitUntil(q); };
