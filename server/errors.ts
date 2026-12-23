export class AppError extends Error {
  status: number; code: string; hi: string; data?: unknown;
  constructor(status: number, code: string, en: string, hi?: string, data?: unknown) { super(en); this.status = status; this.code = code; this.hi = hi || en; this.data = data; }
}
export const bad = (en: string, hi?: string, code = 'bad'): never => { throw new AppError(400, code, en, hi); };
export const deny = (en: string, hi?: string, code = 'denied'): never => { throw new AppError(403, code, en, hi); };
export const gone = (en = 'This profile is not available', hi = 'यह प्रोफ़ाइल उपलब्ध नहीं है'): never => { throw new AppError(404, 'not_found', en, hi); };
