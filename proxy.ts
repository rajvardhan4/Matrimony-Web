/* Runs before every page: the strict content rules (CSP) with a new one-time number each time, and one main address for the site. */
import { NextResponse, type NextRequest } from 'next/server';
const DEV = process.env.NODE_ENV !== 'production', SITE = (() => { try { return new URL(process.env.SITE_URL || ''); } catch { return null; } })();
export function proxy(req: NextRequest) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  if (SITE && host !== SITE.host && (host === 'www.' + SITE.host || 'www.' + host === SITE.host)) return NextResponse.redirect(new URL(req.nextUrl.pathname + req.nextUrl.search, SITE), 308);
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64'), rzp = 'https://checkout.razorpay.com https://api.razorpay.com';
  const csp = [`default-src 'self'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ''}`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' blob: data: https://*.razorpay.com`, `media-src 'self' blob:`, `font-src 'self' data:`, `connect-src 'self' https://*.razorpay.com${DEV ? ' ws://localhost:* ws://127.0.0.1:*' : ''}`, `frame-src ${rzp}`, `worker-src 'self'`, `manifest-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self' https://api.razorpay.com`, `frame-ancestors 'none'`, ...(SITE?.protocol === 'https:' ? ['upgrade-insecure-requests'] : [])].join('; ');
  const h = new Headers(req.headers); h.set('x-nonce', nonce); h.set('content-security-policy', csp);
  const r = NextResponse.next({ request: { headers: h } }); r.headers.set('content-security-policy', csp); r.headers.set('cache-control', 'private, no-store'); return r;
}
export const config = { matcher: [{ source: '/((?!api/|_next/static|_next/image|favicon.ico|sw.js|icons/|manifest.webmanifest|robots.txt|sitemap.xml).*)', missing: [{ type: 'header', key: 'next-router-prefetch' }, { type: 'header', key: 'purpose', value: 'prefetch' }] }] };
