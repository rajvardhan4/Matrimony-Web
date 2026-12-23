import { handle } from '../../../../server/api.ts';
export const dynamic = 'force-dynamic';
type C = { params: Promise<{ path: string[] }> };
const go = async (r: Request, c: C) => handle(r, (await c.params).path);
export { go as GET, go as POST, go as PUT, go as PATCH, go as DELETE };
