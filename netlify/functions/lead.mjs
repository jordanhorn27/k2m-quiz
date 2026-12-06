// POST /api/lead: save a quiz lead, match homes on the server, email the guest, push to Follow Up Boss.
import { store, getActiveListings, getSettings, json, sendEmail, emailKey, unsubUrl, siteUrl, kioskDelayMinutes } from './lib/util.mjs';
import { cleanAnswers, matches, toMatch, PRICES } from '../../public/shared.js';
import { renderMatchEmail, renderFubFailureAlert } from './lib/email.mjs';
import { buildFubEvent, sendToFub, fubNeedsFallbackAlert, fubAlertError } from './lib/fub.mjs';
import { parseCheckin, CHECKIN_SOURCE } from './lib/checkin.mjs';

const clip = (v, n) => String(v ?? '').replace(/[<>]/g, '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, n);

async function rateLimit(s, context) {
  const hour = new Date().toISOString().slice(0, 13), day = hour.slice(0, 10);
  const ipKey = `rl/${day}/${hour}-${String(context?.ip || 'x').replace(/[^a-f0-9.:]/gi, '')}`;
  const dayKey = `rl/${day}/total`;
  const [ipN, dayN] = await Promise.all([s.get(ipKey, { type: 'json' }), s.get(dayKey, { type: 'json' })]);
  if ((ipN || 0) >= 30 || (dayN || 0) >= 300) return json({ error: 'Too many requests. Please try again later.' }, 429);
  await Promise.all([s.setJSON(ipKey, (ipN || 0) + 1), s.setJSON(dayKey, (dayN || 0) + 1)]);
  return null;
}

async function pushLead(L) {
  let fub = { ok: false, status: 'failed (unexpected error)' };
  try {
    fub = await sendToFub(buildFubEvent(L));
  } catch (err) {
    const detail = String(err?.message || err).replace(/\s+/g, ' ').trim().slice(0, 300);
    fub = { ok: false, status: detail ? `failed (unexpected error: ${detail})` : 'failed (unexpected error)' };
    console.log('Follow Up Boss: failed (unexpected error)');
    if (detail) console.log(`Follow Up Boss detail: ${detail}`);
  }
  return fub;
}

async function alertIfFubFailed(fub, L, statusText, replyTo, st) {
  if (!fubNeedsFallbackAlert(fub)) return;
  try {
    const a = renderFubFailureAlert(L, statusText, `${siteUrl()}/admin`, fubAlertError(fub));
    await sendEmail({ to: st.email, subject: a.subject, html: a.html, text: a.text, replyTo });
  } catch {}
}

/** Same store, Follow Up Boss call, and owner fallback email as a quiz lead. No match email. */
async function handleCheckin(b, s, context) {
  if (b.hp) return json({ ok: true, checkIn: true });
  const parsed = parseCheckin(b);
  if (parsed.error) return json({ error: parsed.error }, 400);
  const limited = await rateLimit(s, context);
  if (limited) return limited;

  const st = await getSettings(s);
  const openHouse = clip(st.openHouse, 200);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const L = {
    id, at: new Date().toISOString(), kind: 'check-in', source: CHECKIN_SOURCE,
    ...(openHouse ? { openHouse } : {}),
    first: parsed.first, last: parsed.last, name: parsed.name, email: parsed.email, phone: parsed.phone,
    okEmail: false, okText: parsed.okText, emailStatus: 'none',
  };
  await s.setJSON(`leads/${id}`, L);
  const fub = await pushLead(L);
  await alertIfFubFailed(fub, L, 'not sent (open house check-in)', parsed.email, st);
  return json({ ok: true, checkIn: true });
}

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  let b; try { b = await req.json(); } catch { return json({ error: 'Bad request' }, 400); }
  const s = store();
  if (b?.kind === 'check-in') return handleCheckin(b, s, context);

  const answers = cleanAnswers(b.answers);
  const first = clip(b.first, 40), last = clip(b.last, 40);
  const email = String(b.email || '').trim().slice(0, 120);
  const phone = String(b.phone || '').replace(/[^\d+()\-. ]/g, '').slice(0, 20);
  const source = String(b.source || 'web').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'web';
  const all = await getActiveListings(s);
  const m = matches(all, answers);
  const result = { matches: m.list.map(toMatch), relaxed: m.relaxed };
  const reply = emailed => json({ count: result.matches.length, relaxed: result.relaxed, emailed });

  // Bots fill the hidden field. Show them matches, store and send nothing.
  if (b.hp) return reply(true);
  if (!first || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || b.okEmail !== true) return json({ error: 'Please check your name and email.' }, 400);

  // Rate limits: 30 per hour per network (an open house shares one), 300 per day overall.
  const hour = new Date().toISOString().slice(0, 13), day = hour.slice(0, 10);
  const ipKey = `rl/${day}/${hour}-${String(context?.ip || 'x').replace(/[^a-f0-9.:]/gi, '')}`;
  const dayKey = `rl/${day}/total`;
  const [ipN, dayN] = await Promise.all([s.get(ipKey, { type: 'json' }), s.get(dayKey, { type: 'json' })]);
  if ((ipN || 0) >= 30 || (dayN || 0) >= 300) return json({ error: 'Too many requests. Please try again later.' }, 429);
  await Promise.all([s.setJSON(ipKey, (ipN || 0) + 1), s.setJSON(dayKey, (dayN || 0) + 1)]);

  const st = await getSettings(s);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const L = {
    id, at: new Date().toISOString(), source, first, last, name: [first, last].filter(Boolean).join(' '), email, phone,
    okEmail: true, okText: !!b.okText && !!phone, answers, priceLabel: PRICES[answers.price][0],
    matches: result.matches, relaxed: result.relaxed, emailStatus: 'pending',
  };

  const unsub = await s.get(`unsub/${emailKey(email)}`);
  if (unsub) L.emailStatus = 'unsubscribed';
  else {
    try {
      const e = renderMatchEmail({
        lead: { first, agent: answers.agent, areas: answers.areas, price: L.priceLabel, beds: answers.beds, baths: answers.baths, cond: answers.cond, out: answers.out },
        matches: result.matches, relaxed: result.relaxed, source, openHouse: st.openHouse,
        agent: st, unsubscribeUrl: unsubUrl(email),
      });
      // Open house guests get their email after a delay, so it doesn't land while they're still talking to you.
      const delay = source === 'open-house' ? kioskDelayMinutes(st) : 0;
      const scheduledAt = delay ? new Date(Date.now() + delay * 60000).toISOString() : undefined;
      L.emailId = await sendEmail({
        to: email, subject: e.subject, html: e.html, text: e.text, replyTo: st.email, scheduledAt,
        headers: { 'List-Unsubscribe': `<${unsubUrl(email)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
      });
      if (scheduledAt) { L.emailStatus = 'scheduled'; L.scheduledFor = scheduledAt; } else L.emailStatus = 'sent';
    } catch (err) {
      L.emailStatus = 'failed'; L.emailError = String(err.message || err).slice(0, 300);
    }
  }
  await s.setJSON(`leads/${id}`, L);

  // Follow Up Boss is additive. A failure here must not change the saved lead or the guest response.
  let fub = { ok: false, status: 'failed (unexpected error)' };
  try {
    fub = await sendToFub(buildFubEvent(L));
  } catch (err) {
    const detail = String(err?.message || err).replace(/\s+/g, ' ').trim().slice(0, 300);
    fub = { ok: false, status: detail ? `failed (unexpected error: ${detail})` : 'failed (unexpected error)' };
    console.log('Follow Up Boss: failed (unexpected error)');
    if (detail) console.log(`Follow Up Boss detail: ${detail}`);
  }

  // Jordan's alert is the fallback, and only when Follow Up Boss did not accept the lead.
  if (fubNeedsFallbackAlert(fub)) {
    try {
      const when = L.scheduledFor ? new Date(L.scheduledFor).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) : '';
      const a = renderFubFailureAlert(L, L.emailStatus === 'sent' ? 'sent' : L.emailStatus === 'scheduled' ? `scheduled for ${when} (cancel or send now from the dashboard)` : `${L.emailStatus}${L.emailError ? ' - ' + L.emailError : ''}`, `${siteUrl()}/admin`, fubAlertError(fub));
      await sendEmail({ to: st.email, subject: a.subject, html: a.html, text: a.text, replyTo: email });
    } catch {}
  }

  return reply(L.emailStatus === 'sent' || L.emailStatus === 'scheduled');
};

export const config = { path: '/api/lead' };
