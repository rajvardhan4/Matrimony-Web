/* Writes db/mahesh-milan.sql: all tables and the kundali table in one file, for phpMyAdmin. */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from './local.ts';
loadEnv(); const { files, MIG, rows, text } = await import('../server/data/migrate.ts'), r = rows(), o = ['-- Mahesh Milan: import this once into an EMPTY database (phpMyAdmin > Import). Made by: npm run db:sql', 'SET NAMES utf8mb4;', MIG + ';', ...files().map(text)];
for (let i = 0; i < r.length; i += 1000) o.push('INSERT INTO guna (b, g, total) VALUES ' + r.slice(i, i + 1000).map(x => `(${x.join(',')})`).join(',') + ';');
o.push('INSERT INTO migration (name, at) VALUES ' + files().map(f => `('${f}', UNIX_TIMESTAMP() * 1000)`).join(', ') + ';');
const f = path.resolve(import.meta.dirname, '../db/mahesh-milan.sql'); fs.writeFileSync(f, o.join('\n') + '\n'); console.log('Written: db/mahesh-milan.sql');
