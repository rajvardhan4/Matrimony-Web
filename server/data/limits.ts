import { exec, one, sql } from '../db.ts';
import { AppError } from '../errors.ts';
/** Counts tries in the database, so a limit holds across restarts and processes. */
export async function limit(key: string, max: number, ms: number, en = 'Too many tries. Please wait a little and try again.', hi = 'बहुत बार कोशिश हुई। थोड़ी देर बाद फिर करें।') {
  const t = Date.now(), k = key.slice(0, 120);
  await exec(sql`INSERT INTO rate (k, n, \`until\`) VALUES (${k}, 1, ${t + ms}) ON DUPLICATE KEY UPDATE n = IF(\`until\` < ${t}, 1, n + 1), \`until\` = IF(\`until\` < ${t}, ${t + ms}, \`until\`)`);
  const r = await one<{ n: number; until: number }>(sql`SELECT n, \`until\` FROM rate WHERE k = ${k}`);
  if (r && r.n > max) throw new AppError(429, 'slow_down', en, hi, { wait: Math.ceil((r.until - t) / 1000) });
}
export const clearLimit = (key: string) => exec(sql`DELETE FROM rate WHERE k = ${key.slice(0, 120)}`);
