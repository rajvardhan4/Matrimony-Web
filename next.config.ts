import type { NextConfig } from 'next';
const https = process.env.VERCEL === '1' || (process.env.SITE_URL || '').startsWith('https://');
const secure = [
  { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com"), browsing-topics=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }, ...(https ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : []),
];
const config: NextConfig = {
  poweredByHeader: false, experimental: { agentUpgrade: false }, reactStrictMode: true, compress: true, agentRules: false,
  serverExternalPackages: ['mariadb', 'sharp', 'pdfkit', 'web-push', 'nodemailer', 'unpdf'],
  outputFileTracingRoot: import.meta.dirname,
  outputFileTracingIncludes: { '/**': ['./data/**/*', './db/migrations/**/*'] },
  outputFileTracingExcludes: { '*': ['./.local/**/*', './tests/**/*', './docs/**/*'] },
  turbopack: { root: import.meta.dirname },
  allowedDevOrigins: ['127.0.0.1'],
  headers: async () => [{ source: '/:path*', headers: secure }, { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }],
  ...(process.env.STANDALONE ? { output: 'standalone' as const } : {}),
};
export default config;
