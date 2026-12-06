// /api/admin?action=…: password-protected agent dashboard API.
import { store, json, checkAdmin, getSettings, DEFAULT_SETTINGS, getActiveListings, sendEmail, cancelEmail, unsubUrl, emailKey } from './lib/util.mjs';
import { renderMatchEmail } from './lib/email.mjs';
import { isCheckinLead } from './lib/checkin.mjs';

const num = v => (Number.isFinite(+v) ? +v : 0);
const str = (v, n = 200) => String(v ?? '').slice(0, n);

export default async (req) => {
  if (!checkAdmin(req)) return json({ error: 'Wrong password' }, 401);
  const s = store(), action = new URL(req.url).searchParams.get('action');
  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  switch (action) {
    case 'ping': return json({ ok: true });

    case 'leads': {
      const { blobs } = await s.list({ prefix: 'leads/' });
      const keys = blobs.map(b => b.key).sort().reverse().slice(0, 400);
      const leads = (await Promise.all(keys.map(k => s.get(k, { type: 'json' })))).filter(Boolean);
      return json({ leads });
    }

    case 'deleteLead': await s.delete(`leads/${str(body.id, 60)}`); return json({ ok: true });

    case 'resend': {
      const key = `leads/${str(body.id, 60)}`, L = await s.get(key, { type: 'json' });
      if (!L) return json({ error: 'Lead not found' }, 404);
      if (isCheckinLead(L) || !L.answers) return json({ error: 'This check-in has no quiz email to send.' }, 400);
      if (await s.get(`unsub/${emailKey(L.email)}`)) return json({ error: 'This person unsubscribed.' }, 409);
      const st = await getSettings(s);
      const e = renderMatchEmail({
        lead: { first: L.first, agent: L.answers.agent, areas: L.answers.areas, price: L.priceLabel, beds: L.answers.beds, baths: L.answers.baths, cond: L.answers.cond, out: L.answers.out },
        matches: L.matches, relaxed: L.relaxed, source: L.source, openHouse: st.openHouse, agent: st, unsubscribeUrl: unsubUrl(L.email),
      });
      if (L.emailStatus === 'scheduled' && L.emailId) await cancelEmail(L.emailId).catch(() => false);
      try {
        L.emailId = await sendEmail({ to: L.email, subject: e.subject, html: e.html, text: e.text, replyTo: st.email, headers: { 'List-Unsubscribe': `<${unsubUrl(L.email)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
        L.emailStatus = 'sent'; delete L.emailError; delete L.scheduledFor;
      } catch (err) { L.emailStatus = 'failed'; L.emailError = String(err.message || err).slice(0, 300); }
      await s.setJSON(key, L);
      return json({ lead: L });
    }

    case 'cancelEmail': {
      const key = `leads/${str(body.id, 60)}`, L = await s.get(key, { type: 'json' });
      if (!L) return json({ error: 'Lead not found' }, 404);
      if (L.emailStatus !== 'scheduled') return json({ error: 'That email already went out.' }, 409);
      if (!(await cancelEmail(L.emailId).catch(() => false))) return json({ error: 'Could not cancel. It may have just sent.' }, 409);
      L.emailStatus = 'canceled'; delete L.scheduledFor;
      await s.setJSON(key, L);
      return json({ lead: L });
    }

    case 'listings': {
      const feed = (await s.get('feed', { type: 'json' })) || { items: [] };
      const overrides = (await s.get('overrides', { type: 'json' })) || {};
      return json({ items: feed.items, at: feed.at || null, file: feed.file || '', overrides });
    }

    case 'import': {
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 5000).map(h => ({
        mls: str(h.mls, 60).replace(/[^A-Za-z0-9_-]/g, ''), mlsNo: str(h.mlsNo, 30), office: str(h.office, 80), title: str(h.title, 120), area: str(h.area, 60),
        price: num(h.price), beds: num(h.beds), baths: num(h.baths), sqft: num(h.sqft), lot: num(h.lot),
        cond: ['ready', 'light', 'fixer'].includes(h.cond) ? h.cond : 'light', out: ['yard', 'patio', 'none'].includes(h.out) ? h.out : 'yard', style: num(h.style) % 3,
      })).filter(h => h.mls && h.price > 0);
      if (!items.length) return json({ error: 'No listings in this import.' }, 400);
      const keep = new Set(items.map(h => h.mls));
      const old = (await s.get('overrides', { type: 'json' })) || {};
      const overrides = Object.fromEntries(Object.entries(old).filter(([k]) => keep.has(k)));
      await s.setJSON('feed', { items, at: new Date().toISOString(), file: str(body.file, 120) });
      await s.setJSON('overrides', overrides);
      return json({ ok: true, count: items.length });
    }

    case 'override': {
      const o = (await s.get('overrides', { type: 'json' })) || {}, k = str(body.mls, 60);
      if (body.unavailable) o[k] = 'unavailable'; else delete o[k];
      await s.setJSON('overrides', o);
      return json({ overrides: o });
    }

    case 'settings': {
      if (req.method === 'POST') {
        const next = {};
        for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in body) next[k] = str(body[k], 200).trim();
        await s.setJSON('settings', { ...(await getSettings(s)), ...next });
      }
      return json({ settings: await getSettings(s), activeCount: (await getActiveListings(s)).filter(h => !h.sample).length });
    }

    default: return json({ error: 'Unknown action' }, 400);
  }
};

export const config = { path: '/api/admin' };
