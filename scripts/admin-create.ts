/* Makes an admin login from the command line. The password is asked for and never shown or saved in the command history. */
import readline from 'node:readline';
import { loadEnv } from './local.ts';
loadEnv(); if (!process.stdin.isTTY) { console.error('Run this command yourself in a terminal window.'); process.exit(1); }
const ask = (q: string, hide = false) => new Promise<string>(ok => { const r = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true }); r.question(q, a => { r.close(); if (hide) process.stdout.write('\n'); ok(a.trim()); }); if (hide) (r as unknown as { _writeToOutput: () => void })._writeToOutput = () => { }; });
const { createStaff } = await import('../server/data/admin.ts'), { closePool } = await import('../server/db.ts');
try { const email = await ask('Email: '), name = await ask('Name: '), a = await ask('Password (10 or more characters, not shown): ', true), b = await ask('Password again: ', true); if (a !== b) throw new Error('The two passwords are different'); if (!/^\S+@\S+\.\S+$/.test(email) || name.length < 2) throw new Error('Please give a real email and a name'); await createStaff(email, name, a); console.log('The admin login is ready. Open /admin'); } catch (e) { console.error((e as Error).message); process.exitCode = 1; } finally { await closePool(); }
