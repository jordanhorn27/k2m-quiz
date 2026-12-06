/**
 * Keys To Monterey — "Your home matches" email.
 *
 * renderMatchEmail(data) -> { subject, preheader, html, text }
 *
 * Built for real inboxes: table layout, inline styles, 600px max width,
 * a phone layout via media query, padded-cell buttons that work in Outlook,
 * and a plain-text version for deliverability.
 *
 * data = {
 *   lead:    { first, email, agent: 'yes'|'no', areas: [..], price: '$1M – $1.5M',
 *              beds, baths, cond: 'ready'|'light'|'any', out: 'yard'|'patio'|'any', when },
 *   matches: [{ title, area, price, beds, baths, sqft, lot, cond, why: [..], score, mls }],
 *   relaxed: false,            // true when nothing hit every box ("closest matches")
 *   openHouse: '123 Ocean View Blvd, Pacific Grove',   // optional
 *   agent:   { name, phone, email, dre, team, brokerage, address },
 *   assetBase: 'https://quiz.keys2monterey.com/email', // where email-hero.jpg is hosted
 *   unsubscribeUrl: 'https://quiz.keys2monterey.com/unsubscribe?t=…'
 * }
 */

import { isCheckinLead } from './checkin.mjs';

const C = {
  ink: '#181818', paper: '#FFFFFF', page: '#ECECEC', soft: '#F6F6F6', line: '#E3E3E3',
  mute: '#6B6B6B', orange: '#FF5722', purple: '#673AB7', light: '#F7F7F7',
};
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const lotLabel = l => !l ? '' : l >= 43560 ? (l / 43560).toFixed(1).replace(/\.0$/, '') + ' acres' : Math.round(l).toLocaleString('en-US') + ' sq ft lot';
const COND = { ready: 'Move-in ready', light: 'Some updates', fixer: 'Fixer' };
const WANT = {
  cond: { ready: 'Move-in ready', light: 'Light updates OK', any: 'Open to a project' },
  out: { yard: 'Backyard', patio: 'Patio or balcony', any: null },
};
const digits = p => String(p || '').replace(/\D/g, '');
const telHref = p => { const d = digits(p); return 'tel:+' + (d.length === 10 ? '1' + d : d); };
const telLink = (p, color = C.orange) => `<a href="${telHref(p)}" style="color:${color};text-decoration:none">${esc(p)}</a>`;

function button(href, label, { bg = C.orange, color = C.ink, border = bg } = {}) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate"><tr>
<td align="center" bgcolor="${bg}" style="border-radius:999px;background:${bg};border:2px solid ${border}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:16px;font-weight:700;line-height:20px;color:${color};text-decoration:none;border-radius:999px">${label}</a>
</td></tr></table>`;
}

function chip(text) {
  return `<span style="display:inline-block;margin:0 6px 8px 0;padding:6px 12px;border-radius:999px;background:${C.soft};border:1px solid ${C.line};font-family:${SANS};font-size:13px;line-height:16px;color:${C.ink};white-space:nowrap">${esc(text)}</span>`;
}

function matchCard(m, i, d) {
  const a = d.agent;
  const tourSubject = `Tour request: ${m.title}`;
  const tourBody = `Hi Jordan, I'd love to see ${m.title}. Here are some times that work for me: `;
  const mailto = `mailto:${a.email}?subject=${encodeURIComponent(tourSubject)}&body=${encodeURIComponent(tourBody)}`;
  const specs = [`${m.beds} bd`, `${m.baths} ba`, m.sqft ? `${Math.round(m.sqft).toLocaleString('en-US')} sq ft` : '', lotLabel(m.lot)].filter(Boolean);
  const label = i === 0 ? 'Your top match' : `Match #${i + 1}`;
  const cta = d.lead.agent === 'yes'
    ? `<p style="margin:16px 0 0;font-family:${SANS};font-size:14px;line-height:21px;color:${C.mute}">Share this one with your agent to set up a showing.</p>`
    : `<div style="margin-top:18px">${button(mailto, 'Tour this home &rarr;')}</div>`;

  return `<tr><td class="px" style="padding:0 24px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;border:1px solid ${C.line};border-radius:16px;background:${C.paper}">
<tr><td style="height:6px;line-height:6px;font-size:0;border-radius:16px 16px 0 0;background:${i === 0 ? C.orange : C.purple}">&nbsp;</td></tr>
<tr><td class="card" style="padding:22px 24px 24px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
    <td style="font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${i === 0 ? C.orange : C.purple}">${label}</td>
    <td align="right"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${C.purple};font-family:${SANS};font-size:13px;font-weight:700;line-height:18px;color:#FFFFFF;white-space:nowrap">${esc(m.score)}% match</span></td>
  </tr></table>
  <h2 style="margin:12px 0 2px;font-family:${SERIF};font-size:24px;line-height:29px;font-weight:700;color:${C.ink}">${esc(m.title)}</h2>
  <p style="margin:0;font-family:${SANS};font-size:15px;line-height:22px;color:${C.mute}">${esc(m.area)}${m.mls ? ` &middot; MLS #${esc(m.mls)}` : ''}</p>${m.office ? `\n  <p style="margin:2px 0 0;font-family:${SANS};font-size:13px;line-height:19px;color:${C.mute}">Listed by ${esc(m.office)}</p>` : ''}
  <p class="price" style="margin:12px 0 10px;font-family:${SERIF};font-size:30px;line-height:34px;font-weight:700;color:${C.ink}">${money(m.price)}</p>
  <p style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink}">${specs.map(esc).join(' &nbsp;&middot;&nbsp; ')}</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.soft};border-radius:12px"><tr><td style="padding:14px 16px">
    <p style="margin:0 0 6px;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:${C.mute}">Why it fits you</p>
    ${(m.why || []).slice(0, 4).map(w => `<p style="margin:0 0 4px;font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink}"><span style="color:${C.orange};font-weight:700">&#10003;</span>&nbsp; ${esc(w)}</p>`).join('')}
  </td></tr></table>
  ${cta}
</td></tr></table>
</td></tr>`;
}

const NICK = { 'Pacific Grove': 'PG' };
const list = xs => xs.length <= 1 ? (xs[0] || '') : xs.length === 2 ? `${xs[0]} or ${xs[1]}` : `${xs.slice(0, -1).join(', ')}, or ${xs[xs.length - 1]}`;
function budget(p) {
  const s = String(p || '').replace(/\s+/g, ' ').trim();
  let m = s.match(/^Under (.+)$/i); if (m) return `a budget under ${m[1]}`;
  m = s.match(/^(.+?) ?\+$/); if (m) return `a budget of ${m[1]} or more`;
  m = s.match(/^(.+?) ?[–-] ?(.+)$/); if (m) return `a budget between ${m[1]} and ${m[2]}`;
  return s ? `a budget around ${s}` : '';
}
/** "I have you down as looking for…" — written the way Jordan would say it. */
function summarySentence(L) {
  const areas = (L.areas || []).includes('any') || !(L.areas || []).length ? 'anywhere in Monterey County' : list(L.areas.map(a => NICK[a] || a));
  const parts = [areas.startsWith('anywhere') ? `a property ${areas}` : `a property in ${areas}`];
  const b = budget(L.price); if (b) parts.push(b);
  const cond = { ready: "that's move-in ready", light: 'that may need a few updates' }[L.cond] || '';
  const out = L.out === 'yard' ? 'a backyard' : L.out === 'patio' ? 'at least a patio or balcony' : '';
  let home = `at least a ${L.beds || 1}-bedroom, ${L.baths || 1}+ bathroom home`;
  if (cond) home += ` ${cond}`;
  if (out) home += cond ? ` and has ${out}` : ` with ${out}`;
  parts.push(home);
  return `I have you down as looking for ${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]}.`;
}

const P = (html, extra = '') => `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:25px;color:${C.ink};${extra}">${html}</p>`;

export function renderMatchEmail(d) {
  const a = d.agent, L = d.lead, first = L.first || 'there';
  const n = d.matches.length, hasAgent = L.agent === 'yes';
  const subject = d.relaxed
    ? `${first}, the closest Monterey County homes to what you want`
    : `${first}, ${n === 1 ? 'your top home match' : `your ${n} best-fit homes`} in Monterey County`;
  const preheader = d.relaxed
    ? `Nothing hit every box today, but these come close. I'll watch for the rest.`
    : (d.source || 'open-house') === 'open-house' ? `Great meeting you today. Here are the homes that fit what you're looking for.` : `Here are the homes that fit what you're looking for.`;
  const sms = `sms:${digits(a.phone)}&body=${encodeURIComponent(`Hi Jordan, it's ${first} from the open house. `)}`;
  const firstName = a.name.split(' ')[0];
  const atOpenHouse = (d.source || 'open-house') === 'open-house';
  const opener = !atOpenHouse ? `Thanks for taking the home match quiz on Keys To Monterey!`
    : d.openHouse ? `Great meeting you at the open house at ${esc(d.openHouse)}!` : `Great meeting you at the open house today!`;
  const why = atOpenHouse ? 'you asked for your home matches at an open house' : 'you asked for your home matches on Keys To Monterey';
  const lead2 = d.relaxed
    ? `Nothing on the market checks every box right now, so here are the closest matches. I'll keep an eye out and send you anything new that fits:`
    : `Here ${n === 1 ? 'is your top match' : 'are your top matches'}:`;
  const closing = hasAgent
    ? `Since you're already working with an agent, feel free to pass these along so they can set up showings. And if I can ever answer a question about the Monterey market, just reply.`
    : `Want to see any of these in person? Just reply to this email or text me at ${telLink(a.phone)} and I'll set up private tours around your schedule.`;

  const html = `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(subject)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<style>
  body{margin:0!important;padding:0!important;width:100%!important;background:#FFFFFF}
  a{color:${C.orange}}
  @media (max-width:620px){
    .wrap{width:100%!important}
    .px{padding-left:16px!important;padding-right:16px!important}
    .card{padding:18px 18px 20px!important}
    .price{font-size:26px!important;line-height:30px!important}
    .stack{display:block!important;width:100%!important}
    .stack-gap{padding:12px 0 0!important}
  }
</style>
</head>
<body style="margin:0;padding:0;background:#FFFFFF">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background:#FFFFFF">
<tr><td align="left" style="padding:8px 0 24px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#FFFFFF">

<!-- Note -->
<tr><td class="px" style="padding:16px 24px 6px">
  ${P(`Hi ${esc(first)},`)}
  ${P(opener)}
  ${P(esc(summarySentence(L)))}
  ${P(lead2, 'margin-bottom:18px')}
</td></tr>

<!-- Matches -->
${d.matches.map((m, i) => matchCard(m, i, d)).join('\n')}

<!-- Closing -->
<tr><td class="px" style="padding:8px 24px 4px">
  ${P(closing)}
  ${hasAgent ? '' : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px"><tr>
    <td class="stack">${button(sms, `Text ${esc(firstName)}`)}</td>
    <td class="stack stack-gap" style="padding-left:12px">${button(`mailto:${a.email}?subject=${encodeURIComponent('Home tours')}`, 'Email me', { bg: '#FFFFFF', color: C.ink, border: C.line })}</td>
  </tr></table>`}
  ${P('Talk soon,', 'margin-bottom:2px')}
  ${P(esc(firstName), 'margin-bottom:24px')}
</td></tr>

<!-- Branding -->
<tr><td class="px" style="padding:0 24px 22px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ink}" style="background:${C.ink};border-radius:14px">
<tr><td style="padding:20px 22px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-left:4px solid ${C.purple};padding-left:12px">
    <p style="margin:0;font-family:${SANS};font-size:16px;line-height:20px;font-weight:700;color:${C.light}">${esc(a.name)} &middot; <a href="https://www.keys2monterey.com" target="_blank" style="color:${C.orange};text-decoration:none">Keys To Monterey</a></p>
    <p style="margin:4px 0 0;font-family:${SANS};font-size:13px;line-height:19px;color:#BDBDBD">${telLink(a.phone, '#BDBDBD')} &middot; <a href="mailto:${esc(a.email)}" style="color:${C.orange};text-decoration:none">${esc(a.email)}</a></p>
    <p style="margin:2px 0 0;font-family:${SANS};font-size:13px;line-height:19px;color:#BDBDBD">${esc(a.team)} &middot; ${esc(a.brokerage)} &middot; DRE #${esc(a.dre)}</p>
  </td></tr></table>
</td></tr></table>
</td></tr>

<!-- Footer -->
<tr><td class="px" style="padding:0 24px 8px">
  <p style="margin:0 0 6px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.mute}">You’re getting this because ${why}. Listing details come from the MLS and are deemed reliable but not guaranteed; prices and availability can change.</p>
  ${a.address ? `<p style="margin:0 0 6px;font-family:${SANS};font-size:12px;line-height:18px;color:${C.mute}">${esc(a.name)} &middot; ${esc(a.brokerage)} &middot; ${esc(a.address)}</p>` : ''}
  <p style="margin:0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.mute}">Equal Housing Opportunity &middot; <a href="${esc(d.unsubscribeUrl)}" style="color:${C.mute};text-decoration:underline">Unsubscribe</a></p>
</td></tr>

</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;

  const text = [
    `Hi ${first},`, '',
    opener.replace(/&amp;/g, '&'), '',
    summarySentence(L), '',
    d.relaxed ? "Nothing on the market checks every box right now, so here are the closest matches. I'll keep an eye out and send you anything new that fits:" : `Here ${n === 1 ? 'is your top match' : 'are your top matches'}:`, '',
    ...d.matches.flatMap((m, i) => [
      `${i + 1}. ${m.title} (${m.area})${m.mls ? ` - MLS #${m.mls}` : ''}`,
      `   ${money(m.price)} - ${m.beds} bd / ${m.baths} ba${m.sqft ? ` - ${Math.round(m.sqft).toLocaleString('en-US')} sq ft` : ''}${m.lot ? ` - ${lotLabel(m.lot)}` : ''}`,
      ...(m.office ? [`   Listed by ${m.office}`] : []),
      `   Why it fits: ${(m.why || []).join(', ')}`, '']),
    hasAgent ? "Since you're already working with an agent, feel free to pass these along so they can set up showings."
      : `Want to see any of these in person? Just reply to this email or text me at ${a.phone} and I'll set up private tours around your schedule.`, '',
    'Talk soon,', firstName, '',
    `${a.name} - Keys To Monterey`, `${a.phone} - ${a.email}`, `${a.team} - ${a.brokerage} - DRE #${a.dre}`, '',
    '---',
    `You're getting this because ${why}. ${a.brokerage}, ${a.address}.`,
    `Unsubscribe: ${d.unsubscribeUrl}`,
  ].join('\n');

  return { subject, preheader, html, text };
}


function renderCheckinAlert(L, dashUrl, fubStatus) {
  const where = String(L.openHouse || '').trim();
  const text = [
    `New Open House Check-in: ${L.name}`, '',
    `Email: ${L.email}`,
    `Phone: ${L.phone || '-'}${L.okText ? ' (OK to text)' : ''}`,
    ...(where ? [`Open house: ${where}`] : []),
    '',
    ...(fubStatus ? [`Follow Up Boss: ${fubStatus}`] : []),
    '', `Dashboard: ${dashUrl}`,
  ].join('\n');
  const html = `<div style="font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink};white-space:pre-wrap">${esc(text)}</div>`;
  return { subject: `Open House Check-in: ${L.name}${where ? ` · ${where}` : ''}`, html, text };
}

/** Short heads-up to Jordan. The lead handler sends this only when Follow Up Boss did not accept the lead. */
export function renderLeadAlert(L, statusText, dashUrl, fubStatus) {
  if (isCheckinLead(L)) return renderCheckinAlert(L, dashUrl, fubStatus);
  const m = (L.matches || []).map((x, i) => `${i + 1}. ${x.title} (${x.area}) ${money(x.price)} - ${x.score}% match`).join('\n');
  const when = { now: 'within 3 months', soon: '3-6 months', later: '6-12 months', looking: 'just looking' }[L.answers.when] || '';
  const text = [
    `New ${L.source} lead: ${L.name}`, '',
    `Email: ${L.email}`,
    `Phone: ${L.phone || '-'}${L.okText ? ' (OK to text)' : ''}`,
    `Moving: ${when}`, `Has an agent: ${L.answers.agent === 'yes' ? 'YES' : 'no'}`, '',
    summarySentence({ ...L.answers, price: L.priceLabel }), '',
    'Matches sent:', m, '',
    `Match email: ${statusText}`,
    ...(fubStatus ? [`Follow Up Boss: ${fubStatus}`] : []),
    '', `Dashboard: ${dashUrl}`,
  ].join('\n');
  const html = `<div style="font-family:${SANS};font-size:15px;line-height:22px;color:${C.ink};white-space:pre-wrap">${esc(text)}</div>`;
  return { subject: `New lead: ${L.name}${L.answers.agent === 'yes' ? ' (has an agent)' : ''} · ${L.priceLabel}`, html, text };
}

/** Same heads-up, with a subject that says Follow Up Boss did not take the lead. The body keeps the FUB status or error. */
export function renderFubFailureAlert(L, statusText, dashUrl, fubStatus) {
  const status = fubStatus || 'failed (no status)';
  const alert = renderLeadAlert(L, statusText, dashUrl, status);
  const subject = isCheckinLead(L)
    ? `Follow Up Boss failed - open house check-in: ${L.name}`
    : `Follow Up Boss failed - new lead: ${L.name} · ${L.priceLabel}`;
  return { ...alert, subject };
}
