// GET /api/listings: homes the quiz matches against, plus public agent contact details.
import { store, getActiveListings, getSettings, json } from './lib/util.mjs';

export default async () => {
  const s = store();
  const [items, st] = await Promise.all([getActiveListings(s), getSettings(s)]);
  const agent = { name: st.name, phone: st.phone, email: st.email, dre: st.dre, team: st.team, brokerage: st.brokerage };
  const r = json({ items: items.map(({ mls, mlsNo, title, area, price, beds, baths, sqft, lot, cond, out, style, sample }) => ({ mls, mlsNo, title, area, price, beds, baths, sqft, lot, cond, out, style, sample })), agent });
  r.headers.set('Cache-Control', 'public, max-age=60');
  return r;
};

export const config = { path: '/api/listings' };
