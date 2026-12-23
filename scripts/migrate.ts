import { loadEnv } from './local.ts';
loadEnv();
const { migrate } = await import('../server/data/migrate.ts'), { closePool } = await import('../server/db.ts');
try { const n = await migrate(f => console.log('  ' + f)); console.log(n ? 'Tables are ready.' : 'Tables were already up to date.'); } catch (e) { console.error('The tables could not be made:', (e as Error).message); process.exitCode = 1; } finally { await closePool(); }
