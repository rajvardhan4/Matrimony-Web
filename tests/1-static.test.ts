/* Fails when somebody goes around the permission layer. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
const ROOT = path.resolve(import.meta.dirname, '..'), walk = (d: string): string[] => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(d, e.name)] : []) : [];
const all = ['app', 'server', 'lib', 'ui'].flatMap(d => walk(path.join(ROOT, d))), rel = (f: string) => path.relative(ROOT, f).replace(/\\/g, '/'), src = (f: string) => fs.readFileSync(f, 'utf8');
test('only server/data talks to the database', () => { const bad = all.filter(f => !rel(f).startsWith('server/data/') && rel(f) !== 'server/db.ts' && /from\s+['"][^'"]*\/db(\.ts)?['"]|from\s+['"]mariadb|import\(['"][^'"]*\/db(\.ts)?['"]\)|require\(/.test(src(f))).map(rel); assert.deepEqual(bad, []); });
test('pages and browser code never import data files directly, only through one door', () => {
  const door = new Set(['app/api/v1/[...path]/route.ts', 'server/pages.ts', 'server/api.ts']);
  const bad = all.filter(f => (rel(f).startsWith('app/') || rel(f).startsWith('ui/') || rel(f).startsWith('lib/')) && !door.has(rel(f))).filter(f => [...src(f).matchAll(/^import (?!type )[^;]*?from ['"]([^'"]+)['"]/gm)].some(m => /server\/(data|services|files|db)/.test(m[1]))).map(rel); assert.deepEqual(bad, []);
});
test('no SQL is made from text', () => { const bad = all.filter(f => rel(f).startsWith('server/data/')).filter(f => /\.query\(|rawFile\((?!text\(|MIG)/.test(src(f))).map(rel); assert.deepEqual(bad, []); });
test('every API route has a rule for who may call it', async () => { const { routes } = await import('../server/api.ts'); assert.ok(routes.length > 90); const open = routes.filter(r => r.who === 'public').map(r => r.m + ' ' + r.path.join('/')).sort(); assert.deepEqual(open, OPEN, 'a route became public'); assert.ok(routes.filter(r => r.path[0] === 'admin' && !['setup', 'login'].includes(r.path[1])).every(r => r.who === 'staff')); });
test('every page in the admin menu can be opened', () => { const menu = [.../const N: [^\n]*/.exec(src(path.join(ROOT, 'ui/Admin.tsx')))![0].matchAll(/\['(\w+)', '[A-Z]/g)].map(m => m[1]).filter(k => k !== 'home'), page = src(path.join(ROOT, 'app/admin/[[...x]]/page.tsx')); assert.ok(menu.length >= 8); assert.deepEqual(menu.filter(k => !page.includes(`'${k}'`)), []); });
test('no keys and no charts in the code', () => { for (const f of all) { const s = src(f); assert.ok(!/rzp_(live|test)_[A-Za-z0-9]{6,}/.test(s), rel(f)); assert.ok(!/chart\.js|recharts|d3-/.test(s), rel(f)); } });
const OPEN = ['GET admin/setup', 'GET config', 'GET invites/:token', 'GET open/:id', 'GET photos/:id/:size', 'GET places', 'GET shared/:token', 'GET stories', 'GET stories/:id/photo', 'GET test/outbox', 'POST admin/login', 'POST admin/setup', 'POST auth/biodata', 'POST auth/choose', 'POST auth/login', 'POST auth/login/code', 'POST auth/otp', 'POST auth/otp/check', 'POST auth/register', 'POST auth/reset', 'POST auth/reset/check', 'POST invites/:token'].sort();
