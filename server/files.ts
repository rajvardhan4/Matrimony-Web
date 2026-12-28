/* Photos, voice notes, chat files and biodata live in one private folder outside the website. They leave it only through routes that check permission. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { FILES_IN_DB, UPLOAD_DIR } from './env.ts';
import { boxDrop, boxOk, boxPut, boxRead } from './data/filebox.ts';
import { AppError } from './errors.ts';
export type Kind = 'photo' | 'voice' | 'chat' | 'bio' | 'story';
const checked = (name: string) => { if (!NAME.test(name)) throw new AppError(404, 'not_found', 'Not found'); return name; };
const NAME = /^[A-Za-z0-9_-]{16,40}(\.[a-z]{1,8})?\.[a-z0-9]{2,5}$/;
function where(kind: Kind, name: string) {
  if (!UPLOAD_DIR) throw new AppError(503, 'no_folder', 'The photo folder is not set up yet (UPLOAD_DIR).', 'फ़ोटो का फ़ोल्डर अभी तय नहीं है।');
  checked(name); return path.join(/* turbopackIgnore: true */ UPLOAD_DIR, kind, name.slice(0, 2).toLowerCase().replace(/[^a-z0-9]/g, '_'), name);
}
export async function put(kind: Kind, name: string, data: Buffer) { if (FILES_IN_DB) return boxPut(kind, checked(name), data); const f = where(kind, name); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f + '.part', data); await fs.rename(f + '.part', f); }
export async function read(kind: Kind, name: string): Promise<Buffer> { if (FILES_IN_DB) { const d = await boxRead(kind, checked(name)); if (d) return d; throw new AppError(404, 'not_found', 'This file is not available', 'यह फ़ाइल उपलब्ध नहीं है'); } try { return await fs.readFile(where(kind, name)); } catch (e) { if (e instanceof AppError) throw e; throw new AppError(404, 'not_found', 'This file is not available', 'यह फ़ाइल उपलब्ध नहीं है'); } }
export async function drop(kind: Kind, names: string[]) { if (FILES_IN_DB) return boxDrop(kind, names); for (const n of names) try { await fs.unlink(where(kind, n)); } catch { /* already gone */ } }
/** A picture in a chat is kept twice: as it was sent, and small for the conversation. */
export const chatFiles = (f: string) => f.endsWith('.jpg') ? [f, f.replace('.jpg', '.small.jpg')] : [f];
export const photoFiles = (id: string) => ['full', 'card', 'face', 'blur'].map(s => `${id}.${s}.jpg`);
export async function folderOk() { if (FILES_IN_DB) return boxOk(); try { await put('photo', 'write-test-0000000.tmp.txt', Buffer.from('ok')); await drop('photo', ['write-test-0000000.tmp.txt']); return true; } catch { return false; } }
