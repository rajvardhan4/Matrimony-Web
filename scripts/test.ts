/* Runs every test file at the same time, each on a database of its own ("sambandh_test_1", "_2", ...). Your sample data is not touched. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import mariadb from 'mariadb';
import { localDb } from './local.ts';
await localDb(); const ROOT = path.resolve(import.meta.dirname, '..'), only = process.argv.slice(2), files = fs.readdirSync(path.join(ROOT, 'tests')).filter(f => f.endsWith('.test.ts') && (!only.length || only.some(o => f.includes(o)))).sort();
const run = async (f: string, n: number) => {
  const u = new URL(process.env.DATABASE_URL!), db = 'sambandh_test_' + (n + 1), up = path.join(ROOT, '.local', 'uploads-test', String(n + 1)); fs.rmSync(up, { recursive: true, force: true });
  const c = await mariadb.createConnection({ host: u.hostname, port: +u.port, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: 'sambandh' }); await c.query('DROP DATABASE IF EXISTS ' + db); await c.query(`CREATE DATABASE ${db} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`); await c.end(); u.pathname = '/' + db;
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: u.href, UPLOAD_DIR: process.env.TEST_FILES === 'database' ? 'database' : up, SITE_URL: 'http://localhost:3100', ADMIN_SETUP_KEY: 'test-setup-key-1234567890', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '', RAZORPAY_WEBHOOK_SECRET: '', MSG91_AUTH_KEY: '', NODE_ENV: 'test' };
  return new Promise<boolean>(ok => { const p = spawn(process.execPath, ['--no-warnings', '--test', '--test-reporter=spec', path.join('tests', f)], { cwd: ROOT, env, windowsHide: true }); let o = ''; p.stdout.on('data', d => { o += d; }); p.stderr.on('data', d => { o += d; }); p.on('close', x => { console.log(`\n===== ${f} =====\n` + o.split('\n').filter(l => !l.startsWith('[test ')).join('\n')); ok(x === 0); }); });
};
const r = await Promise.all(files.map(run)), bad = files.filter((_, i) => !r[i]); console.log(bad.length ? `\nFAILED: ${bad.join(', ')}` : '\nAll tests passed'); process.exit(bad.length ? 1 : 0);
