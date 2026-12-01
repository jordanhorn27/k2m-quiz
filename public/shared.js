// Shared by the browser quiz and the server functions, so matching is identical in both.

export const AREAS = ['Monterey', 'Pacific Grove', 'Carmel', 'Carmel Valley', 'Pebble Beach', 'Seaside / Sand City', 'Marina', 'Salinas', 'Prunedale'];

export const PRICES = [
  ['Under $700K', 0, 700000],
  ['$700K – $1M', 700000, 1000000],
  ['$1M – $1.5M', 1000000, 1500000],
  ['$1.5M – $2.5M', 1500000, 2500000],
  ['$2.5M – $4M', 2500000, 4000000],
  ['$4M – $7M', 4000000, 7000000],
  ['$7M +', 7000000, 1e9],
];

export const Q = [
  { k: 'areas', multi: true, t: 'Where would you love to live?', s: 'Pick as many as you like, then tap Next.', o: [...AREAS.map(a => [a, a]), ['any', 'Open to anywhere']] },
  { k: 'beds', t: 'How many bedrooms?', o: [[1, '1+'], [2, '2+'], [3, '3+'], [4, '4+'], [5, '5+']] },
  { k: 'baths', t: 'How many bathrooms?', o: [[1, '1+'], [2, '2+'], [3, '3+']] },
  { k: 'out', t: 'Outdoor space?', o: [['yard', 'Need a backyard'], ['patio', 'A patio or balcony is enough'], ['any', "Doesn't matter"]] },
  { k: 'lot', t: 'Lot size?', o: [['any', 'No preference'], ['std', 'Standard lot'], ['big', 'Big lot', '¼ acre or more'], ['acre', 'Acreage', '1 acre or more']] },
  { k: 'when', t: 'When are you hoping to move?', o: [['now', 'Within 3 months'], ['soon', '3–6 months'], ['later', '6–12 months'], ['looking', 'Just looking']] },
  { k: 'agent', t: 'Are you already working with an agent?', o: [['no', 'Not yet'], ['yes', 'Yes, I have an agent']] },
  { k: 'price', t: "What's your price range?", s: 'A rough range is perfect.', o: PRICES.map((p, i) => [i, p[0]]) },
];

export const CONDL = { ready: 'Move-in ready', light: 'Some updates', fixer: 'Fixer' };
const LOTS = { any: 0, std: 0, big: 10890, acre: 43560 };

// Demo homes, used only until the first MLS CSV import.
export const SAMPLE = [
  { mls: 's1', title: 'Craftsman cottage near the rec trail', area: 'Pacific Grove', price: 1495000, beds: 3, baths: 2, sqft: 1640, lot: 4200, cond: 'ready', out: 'yard', style: 0, sample: true },
  { mls: 's2', title: 'Skyline Forest home with bay peeks', area: 'Monterey', price: 1725000, beds: 4, baths: 2.5, sqft: 2180, lot: 9500, cond: 'light', out: 'yard', style: 1, sample: true },
  { mls: 's3', title: 'Storybook cottage, walk to Ocean Ave', area: 'Carmel', price: 2395000, beds: 2, baths: 2, sqft: 1250, lot: 4000, cond: 'ready', out: 'patio', style: 0, sample: true },
  { mls: 's4', title: 'Sunbelt ranch on just over an acre', area: 'Carmel Valley', price: 2650000, beds: 4, baths: 3, sqft: 2900, lot: 47900, cond: 'ready', out: 'yard', style: 1, sample: true },
  { mls: 's5', title: 'Starter home with a big backyard', area: 'Seaside / Sand City', price: 849000, beds: 3, baths: 2, sqft: 1380, lot: 5600, cond: 'light', out: 'yard', style: 1, sample: true },
  { mls: 's6', title: 'Newer build in The Dunes', area: 'Marina', price: 1049000, beds: 4, baths: 2.5, sqft: 2050, lot: 4800, cond: 'ready', out: 'yard', style: 2, sample: true },
  { mls: 's7', title: 'Creekbridge two-story, cul-de-sac', area: 'Salinas', price: 789000, beds: 4, baths: 2, sqft: 1850, lot: 6100, cond: 'ready', out: 'yard', style: 2, sample: true },
  { mls: 's8', title: 'Solid-bones fixer with garage', area: 'Salinas', price: 585000, beds: 3, baths: 1, sqft: 1100, lot: 5000, cond: 'fixer', out: 'yard', style: 1, sample: true },
  { mls: 's9', title: 'Quiet 2+ acres with room for animals', area: 'Prunedale', price: 899000, beds: 3, baths: 2, sqft: 1720, lot: 100000, cond: 'light', out: 'yard', style: 1, sample: true },
  { mls: 's10', title: 'Forest-setting home off 17-Mile Drive', area: 'Pebble Beach', price: 3950000, beds: 4, baths: 4, sqft: 3400, lot: 26000, cond: 'ready', out: 'yard', style: 2, sample: true },
  { mls: 's11', title: 'Downtown condo with balcony', area: 'Monterey', price: 749000, beds: 2, baths: 2, sqft: 1050, lot: 0, cond: 'ready', out: 'patio', style: 2, sample: true },
  { mls: 's12', title: 'Townhome near the beach trails', area: 'Marina', price: 619000, beds: 2, baths: 1.5, sqft: 980, lot: 0, cond: 'light', out: 'patio', style: 2, sample: true },
];

export function lotLabel(l) {
  return !l ? 'No private lot' : l >= 43560 ? (l / 43560).toFixed(1) + '-acre lot' : Math.round(l).toLocaleString('en-US') + ' sq ft lot';
}

/** Validate and normalize quiz answers (from an untrusted client). */
export function cleanAnswers(a = {}) {
  const pick = (k, v) => { const q = Q.find(x => x.k === k); return q.o.some(o => String(o[0]) === String(v)) ? v : null; };
  const areas = Array.isArray(a.areas) ? a.areas.filter(x => x === 'any' || AREAS.includes(x)).slice(0, 10) : [];
  const out = {
    areas: areas.length ? areas : ['any'],
    beds: Number(pick('beds', a.beds) ?? 1), baths: Number(pick('baths', a.baths) ?? 1),
    cond: 'any', out: pick('out', a.out) ?? 'any', lot: pick('lot', a.lot) ?? 'any',
    when: pick('when', a.when) ?? 'looking', agent: pick('agent', a.agent) ?? 'no',
    price: Number(pick('price', a.price) ?? 3),
  };
  return out;
}

export function score(h, A) {
  const p = PRICES[A.price], why = []; let s = 0;
  // Weights: budget 20, beds 30, baths 20, outdoor space 15, lot 15 = 100. (Condition isn't in the MLS export, so it's not scored.)
  if (p[2] >= 1e9) {
    // Open-ended top range: favor homes nearer the bottom of it ($7M+ buyers see $7–14M before $40M estates).
    if (h.price <= p[1] * 2) { s += 20; why.push('Within your budget'); } else if (h.price <= p[1] * 3) s += 12; else s += 4;
  } else if (h.price <= p[2]) { s += 20; why.push('Within your budget'); } else if (h.price <= p[2] * 1.05) s += 8;
  if (h.beds >= A.beds) { s += 30; why.push(`${h.beds} bedrooms`); } else if (h.beds === A.beds - 1) s += 12;
  if (h.baths >= A.baths) { s += 20; why.push(`${h.baths} baths`); } else if (h.baths >= A.baths - 1) s += 8;
  const o = { yard: { yard: 15, patio: 4, none: 0 }, patio: { yard: 15, patio: 15, none: 5 }, any: { yard: 15, patio: 15, none: 15 } }[A.out][h.out] ?? 0;
  s += o; if (o === 15 && A.out !== 'any') why.push(h.out === 'yard' ? 'Has a backyard' : 'Patio / balcony');
  const lotOk = A.lot === 'any' || (A.lot === 'std' ? h.lot > 0 && h.lot < 10890 : h.lot >= LOTS[A.lot]);
  if (lotOk) { s += 15; if (A.lot !== 'any') why.push(lotLabel(h.lot)); }
  return { h, s, why };
}

/** Top 3 homes for a set of answers. Relaxes filters when nothing fits. */
export function matches(all, A) {
  const p = PRICES[A.price];
  const inArea = h => A.areas.includes('any') || A.areas.includes(h.area);
  let pool = all.filter(h => inArea(h) && h.price <= p[2] * 1.05 && h.price >= p[1] * 0.85), relaxed = false;
  if (!pool.length) { pool = all.filter(h => h.price <= p[2] * 1.05); relaxed = true; }
  if (!pool.length) { pool = all; relaxed = true; }
  // Ties go to the home priced closest to the middle of their range (or just above the floor for the top range).
  const target = p[2] >= 1e9 ? p[1] * 1.4 : (p[1] + p[2]) / 2;
  return { list: pool.map(h => score(h, A)).sort((a, b) => b.s - a.s || Math.abs(a.h.price - target) - Math.abs(b.h.price - target)).slice(0, 3), relaxed };
}

/** Compact match record for storage, the browser and the email. */
export const toMatch = r => ({ mls: r.h.mlsNo || '', office: r.h.office || '', title: r.h.title, area: r.h.area, price: r.h.price, beds: r.h.beds, baths: r.h.baths, sqft: r.h.sqft, lot: r.h.lot, cond: r.h.cond, style: r.h.style ?? 0, why: r.why.slice(0, 4), score: r.s, sample: !!r.h.sample });
