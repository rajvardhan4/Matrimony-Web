/* The free local test version of SMS and email: it only writes to a table on this computer. */
import { all, exec, sql } from '../db.ts';
import { TEST_MODE } from '../env.ts';
export async function keep(kind: 'sms' | 'email', target: string, text: string) { if (!TEST_MODE) throw new Error('Test outbox is not available here'); await exec(sql`INSERT INTO test_outbox (kind, target, text, created) VALUES (${kind}, ${target}, ${text}, ${Date.now()})`); console.log(`[test ${kind}] ${target}: ${text.split('\n')[0]}`); }
export async function peek(n = 20) { if (!TEST_MODE) return []; return all(sql`SELECT kind, target, text, created FROM test_outbox ORDER BY id DESC LIMIT ${n}`); }
