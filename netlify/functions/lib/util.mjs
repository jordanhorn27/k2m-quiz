import { getStore } from '@netlify/blobs';
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import { SAMPLE } from '../../../public/shared.js';

export const DEFAULT_SETTINGS = {
  name: 'Jordan Horn', email: 'Jordan@Keys2Monterey.com', phone: '831.250.9759', dre: '02339485',
  team: 'Langham Properties Group', brokerage: 'Monterey Coast Realty',
  address: 'PO Drawer C, Carmel-by-the-Sea, CA 93921', openHouse: '', kioskDelay: '30', priceCap: '',
};

export const env = k => (globalThis.Netlify?.env?.get?.(k)) ?? process.env[k] ?? '';
export const store = () => getStore({ name: 'quiz', consistency: 'strong' });

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

// The old number (831.676.6101) may still be saved in dashboard Settings > Mobile; use the current default instead.
const RETIRED_PHONE = '8316766101';

export async function getSettings(s = store()) {
  const v = await s.get('settings', { type: 'json' });
  const out = { ...DEFAULT_SETTINGS, ...(v || {}) };
  if (String(out.phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '') === RETIRED_PHONE) out.phone = DEFAULT_SETTINGS.phone;
  return out;
}

/** Homes the quiz matches against: imported MLS listings minus "not available", or the demo set. */
export async function getActiveListings(s = store()) {
  const feed = await s.get('feed', { type: 'json' });
  const ov = (await s.get('overrides', { type: 'json' })) || {};
  const cap = Number(String((await s.get('settings', { type: 'json' }))?.priceCap || '').replace(/[^0-9.]/g, '')) || 0;
  const ok = h => ov[h.mls] !== 'unavailable' && (!cap || h.price <= cap);
  const items = (feed?.items || []).filter(ok);
  return items.length ? items : SAMPLE.filter(h => !cap || h.price <= cap);
}

export const siteUrl = () => (env('SITE_URL') || env('URL') || 'https://quiz.keys2monterey.com').replace(/\/$/, '');
const secret = () => env('UNSUB_SECRET') || env('ADMIN_PASSWORD') || 'change-me';
export const emailKey = e => createHash('sha256').update(String(e).trim().toLowerCase()).digest('hex').slice(0, 32);
export const unsubToken = e => createHmac('sha256', secret()).update(String(e).trim().toLowerCase()).digest('hex').slice(0, 32);
export const unsubUrl = e => `${siteUrl()}/api/unsubscribe?e=${encodeURIComponent(e)}&t=${unsubToken(e)}`;

export function checkAdmin(req) {
  const want = env('ADMIN_PASSWORD');
  const got = req.headers.get('x-admin-key') || '';
  if (!want || !got) return false;
  const a = Buffer.from(want), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Send through Resend. Returns the Resend id or throws. */
export async function sendEmail({ to, subject, html, text, replyTo, headers, scheduledAt }) {
  const key = env('RESEND_API_KEY');
  if (!key) throw new Error('RESEND_API_KEY is not set');
  const from = env('FROM_EMAIL') || 'Jordan Horn <jordan@keys2monterey.com>';
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text, reply_to: replyTo, headers, ...(scheduledAt ? { scheduled_at: scheduledAt } : {}) }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.message || `Resend error ${r.status}`);
  return body.id;
}

/** Cancel a scheduled Resend email (best effort). */
export async function cancelEmail(id) {
  const key = env('RESEND_API_KEY');
  if (!key || !id) return false;
  const r = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${key}` } });
  return r.ok;
}

/** Minutes to hold open house emails so guests don't get them while still standing there. */
export const kioskDelayMinutes = st => Math.min(1440, Math.max(0, Math.round(Number(st.kioskDelay ?? 30) || 0)));
