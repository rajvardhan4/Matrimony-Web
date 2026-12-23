import { loadEnv } from './local.ts';
loadEnv(); const { TEST_MODE } = await import('../server/env.ts');
if (!TEST_MODE) { console.error('Sample families can be made only on your own computer, never on a live site.'); process.exit(1); }
