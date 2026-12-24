/* SMS. Real version: MSG91 Flow API (India, needs DLT registration). Local version: a table on this computer. */
import { SMS, TEST_MODE } from '../env.ts';
import { AppError } from '../errors.ts';
import { keep } from '../data/outbox.ts';
export type SmsKind = 'otp' | 'invite' | 'alert';
/** `vars` must match the variables of the approved DLT template: otp -> OTP; invite -> NAME, LINK; alert -> LINK. */
const off = () => new AppError(503, 'sms_off', 'SMS is not set up yet. Please contact the helpline.', 'SMS अभी चालू नहीं है। हेल्पलाइन से संपर्क करें।');
/** Asked before a code is made, so that nobody waits for an SMS that can never come. The answer is the same for every number. */
export const smsOn = (kind: SmsKind) => TEST_MODE || !!(SMS.key && SMS[kind]);
export function needSms(kind: SmsKind) { if (!smsOn(kind)) throw off(); }
export async function sendSms(to: string, kind: SmsKind, vars: Record<string, string>) {
  if (TEST_MODE) return keep('sms', to, { otp: `Your code is ${vars.OTP}. Do not share it.`, invite: `${vars.NAME} added you to a marriage profile. Join: ${vars.LINK}`, alert: `You have new activity on your marriage profile: ${vars.LINK}` }[kind]);
  const template = SMS[kind];
  if (!SMS.key || !template) throw off();
  const r = await fetch('https://control.msg91.com/api/v5/flow', { method: 'POST', headers: { authkey: SMS.key, 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ template_id: template, short_url: '0', recipients: [{ mobiles: to.replace('+', ''), ...vars }] }), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({})) as { type?: string };
  if (!r.ok || j.type === 'error') { console.error('SMS failed', r.status); throw new AppError(502, 'sms_failed', 'The SMS could not be sent. Please try again in a minute.', 'SMS नहीं जा सका। एक मिनट बाद फिर कोशिश करें।'); }
}
