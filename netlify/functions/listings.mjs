// GET /api/listings: public agent contact details for the quiz header.
// Listing data never leaves the server: matching happens in /api/lead and results go out by email only.
import { store, getSettings, json } from './lib/util.mjs';

export default async () => {
  const st = await getSettings(store());
  const r = json({
    agent: { name: st.name, phone: st.phone, email: st.email, dre: st.dre, team: st.team, brokerage: st.brokerage },
    openHouse: st.openHouse || '',
  });
  r.headers.set('Cache-Control', 'public, max-age=60');
  return r;
};

export const config = { path: '/api/listings' };
