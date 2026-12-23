/* One command for your own computer: starts the local database, updates the tables, adds the sample families the first time, and opens the site on http://localhost:3100 */
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { localDb } from './local.ts';
const ROOT = path.resolve(import.meta.dirname, '..'), run = (f: string) => { const r = spawnSync(process.execPath, ['--no-warnings', path.join('scripts', f)], { cwd: ROOT, stdio: 'inherit' }); if (r.status) process.exit(r.status); };
try { await localDb(); } catch (e) { console.error((e as Error).message); process.exit(1); }
run('migrate.ts'); run('seed.ts');
const p = spawn(process.execPath, [path.join('node_modules', 'next', 'dist', 'bin', 'next'), 'dev', '-H', '127.0.0.1', '-p', '3100'], { cwd: ROOT, stdio: 'inherit' });
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => p.kill(s)); p.on('exit', c => process.exit(c ?? 0));
