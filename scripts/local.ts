/* The database and settings for this computer only. Used by the site, the tests and the sample data. */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import mariadb from 'mariadb';
import * as webpush from 'web-push';

const ROOT = path.resolve(import.meta.dirname, '..'), L = path.join(ROOT, '.local'), BIN = path.join(L, 'mariadb', 'bin'), DATA = path.join(L, 'db');
export const DB_PORT = 3307;
const open = (port: number) => new Promise<boolean>(ok => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); ok(true); }); s.on('error', () => ok(false)); s.setTimeout(1500, () => { s.destroy(); ok(false); }); });
const rnd = (n = 24) => crypto.randomBytes(n).toString('base64url');

export function loadEnv() { const f = path.join(ROOT, '.env.local'); if (fs.existsSync(f)) process.loadEnvFile(f); }
/** Makes .env.local with random local passwords the first time. Never touches a file that is already there. */
function envFile() {
  fs.mkdirSync(L, { recursive: true }); fs.writeFileSync(path.join(L, 'this-is-my-computer'), 'The free test SMS, email and payment work only while this file exists. Never copy it to a server.\n');
  const f = path.join(ROOT, '.env.local'); if (fs.existsSync(f)) return;
  const v = webpush.generateVAPIDKeys();
  fs.writeFileSync(f, `# Only for this computer. Never commit this file.\nLOCAL_TEST=1\nSITE_URL=http://localhost:3100\nDATABASE_URL=mysql://sambandh:${rnd()}@127.0.0.1:${DB_PORT}/sambandh\nAPP_SECRET=${rnd(36)}\nCRON_KEY=${rnd()}\nVAPID_PUBLIC_KEY=${v.publicKey}\nVAPID_PRIVATE_KEY=${v.privateKey}\n`);
}
export async function localDb() {
  envFile(); loadEnv();
  const u = new URL(process.env.DATABASE_URL || ''); if (u.hostname !== '127.0.0.1' || +u.port !== DB_PORT) { console.log('DATABASE_URL is not the local test database, so it is used as it is.'); return; }
  if (!await open(DB_PORT)) {
    if (!fs.existsSync(path.join(BIN, 'mariadbd.exe'))) throw new Error(`MariaDB is missing. Unpack the official "Windows ZIP" of MariaDB 10.6 from https://mariadb.org/download into ${path.join(L, 'mariadb')} and start again.`);
    const rootFile = path.join(L, 'db-root.txt');
    if (!fs.existsSync(path.join(DATA, 'mysql'))) {
      console.log('Making a new local database (only once)...'); const pw = rnd(); fs.writeFileSync(rootFile, pw);
      const r = spawnSync(path.join(BIN, 'mariadb-install-db.exe'), ['--datadir=' + DATA, '--password=' + pw, '--port=' + DB_PORT], { encoding: 'utf8', windowsHide: true });
      if (r.status !== 0) throw new Error('The local database could not be made: ' + (r.stderr || r.stdout || r.error));
      fs.writeFileSync(path.join(DATA, 'my.ini'), `[mysqld]\ndatadir=${DATA.replace(/\\/g, '/')}\nport=${DB_PORT}\nbind-address=127.0.0.1\ncharacter-set-server=utf8mb4\ncollation-server=utf8mb4_unicode_ci\ninnodb_buffer_pool_size=96M\ninnodb_flush_log_at_trx_commit=2\nmax_connections=60\nskip-name-resolve\nskip-log-bin\n`);
    }
    const log = fs.openSync(path.join(L, 'db.log'), 'a');
    spawn(path.join(BIN, 'mariadbd.exe'), ['--defaults-file=' + path.join(DATA, 'my.ini'), '--console'], { detached: true, stdio: ['ignore', log, log], windowsHide: true }).unref();
    for (let i = 0; i < 80 && !await open(DB_PORT); i++) await new Promise(r => setTimeout(r, 250));
    if (!await open(DB_PORT)) throw new Error('The local database did not start. See .local/db.log');
  }
  const user = decodeURIComponent(u.username), pass = decodeURIComponent(u.password);
  try { const t = await mariadb.createConnection({ host: '127.0.0.1', port: DB_PORT, user, password: pass, database: 'sambandh' }); await t.query('CREATE DATABASE IF NOT EXISTS sambandh_test_1 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'); await t.end(); } catch {
    const c = await mariadb.createConnection({ host: '127.0.0.1', port: DB_PORT, user: 'root', password: fs.readFileSync(path.join(L, 'db-root.txt'), 'utf8').trim() });
    await c.query('CREATE DATABASE IF NOT EXISTS sambandh CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    for (const h of ['127.0.0.1', 'localhost']) { await c.query('CREATE OR REPLACE USER ?@? IDENTIFIED BY ?', [user, h, pass]); for (const d of ['sambandh', 'sambandh\\_test\\_%']) await c.query('GRANT ALL ON `' + d + '`.* TO ?@?', [user, h]); }
    await c.end();
  }
}
export function stopDb() {
  const f = path.join(L, 'db-root.txt'); if (!fs.existsSync(f)) return;
  spawnSync(path.join(BIN, 'mariadb-admin.exe'), ['-h127.0.0.1', '-P' + DB_PORT, '-uroot', 'shutdown'], { env: { ...process.env, MYSQL_PWD: fs.readFileSync(f, 'utf8').trim() }, stdio: 'ignore', windowsHide: true });
}
