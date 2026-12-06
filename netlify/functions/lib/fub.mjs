// Follow Up Boss: POST https://api.followupboss.com/v1/events
// Field names follow https://docs.followupboss.com/reference/events-post
// That endpoint has no parameter to suppress action plans or automations.
// Registration triggers both; Visited Open House triggers action plans.
// A plan assigned to this source in FUB Lead Flow will still run.
import { env } from './util.mjs';
import { PRICES, Q } from '../../../public/shared.js';
import { CHECKIN_SOURCE, isCheckinLead } from './checkin.mjs';

const FUB_URL = 'https://api.followupboss.com/v1/events';
const TIMEOUT_MS = 5000;
const SOURCE_NAME = 'Keys2Monterey Home Match Quiz';
const SYSTEM_NAME = 'K2M Quiz';

const ANSWER_LABEL = {
  areas: 'Area',
  beds: 'Bedrooms',
  baths: 'Bathrooms',
  out: 'Outdoor space',
  lot: 'Lot size',
  when: 'Timeframe',
  agent: 'Has an agent',
  price: 'Price range',
};

function optionLabel(k, v) {
  const q = Q.find(x => x.k === k);
  const o = q?.o.find(x => String(x[0]) === String(v));
  return o ? String(o[1]) : '';
}

function areaNames(answers) {
  const areas = Array.isArray(answers?.areas) ? answers.areas.filter(Boolean) : [];
  if (!areas.length || areas.includes('any')) return [];
  return areas;
}

function answerLines(lead) {
  const a = lead.answers || {};
  return Q.map(q => {
    let value = '';
    if (q.k === 'areas') {
      const names = areaNames(a);
      value = names.length ? names.join(', ') : 'Open to anywhere';
    } else if (q.k === 'price') {
      value = lead.priceLabel || optionLabel('price', a.price);
    } else {
      value = optionLabel(q.k, a[q.k]);
    }
    return `${ANSWER_LABEL[q.k] || q.k}: ${value}`;
  });
}

function money(n) {
  const v = Number(n);
  return Number.isFinite(v) ? `$${Math.round(v).toLocaleString('en-US')}` : '';
}

function matchLines(lead) {
  const list = Array.isArray(lead.matches) ? lead.matches : [];
  const head = lead.relaxed ? 'Closest matches:' : 'Top matches:';
  if (!list.length) return [head, 'None'];
  return [head, ...list.map((m, i) => {
    const where = m.area ? ` (${m.area})` : '';
    const price = money(m.price);
    const score = m.score != null && m.score !== '' ? `${m.score}% match` : '';
    const tail = [price, score].filter(Boolean).join(' - ');
    return `${i + 1}. ${m.title || 'Home'}${where}${tail ? ` ${tail}` : ''}`;
  })];
}

function tagsFor(lead) {
  const a = lead.answers || {};
  const names = areaNames(a);
  const tags = [
    'K2M Quiz',
    ...(names.length ? names : ['Open to anywhere']),
    lead.priceLabel || optionLabel('price', a.price),
    optionLabel('when', a.when),
    `Has agent: ${a.agent === 'yes' ? 'yes' : 'no'}`,
    `Email consent: ${lead.okEmail ? 'yes' : 'no'}`,
    `Text consent: ${lead.okText ? 'yes' : 'no'}`,
  ];
  const out = [];
  for (const t of tags) {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

function propertySearchFor(lead) {
  const a = lead.answers || {};
  const ps = {};
  const band = PRICES[a.price];
  if (band) {
    const min = Number(band[1]);
    const max = Number(band[2]);
    if (Number.isFinite(min)) ps.minPrice = min;
    // 1e9 is the quiz's open-ended sentinel for "$7M +", not a real ceiling.
    if (Number.isFinite(max) && max < 1e9) ps.maxPrice = max;
  }
  const beds = Number(a.beds);
  const baths = Number(a.baths);
  if (Number.isInteger(beds)) ps.minBedrooms = beds;
  if (Number.isFinite(baths)) ps.minBathrooms = baths;
  const names = areaNames(a);
  if (names.length === 1) ps.city = names[0];
  return ps;
}

function checkinTags(lead) {
  const where = String(lead.openHouse || '').replace(/\s+/g, ' ').trim();
  const tags = [
    CHECKIN_SOURCE,
    ...(where ? [where] : []),
    `Text consent: ${lead.okText ? 'yes' : 'no'}`,
  ];
  const out = [];
  for (const t of tags) {
    const s = String(t || '').replace(/\s+/g, ' ').trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Check-in visitors did not take the quiz, so the event carries no quiz answers. */
function buildCheckinEvent(lead) {
  const person = {
    firstName: lead.first || '',
    tags: checkinTags(lead),
  };
  if (lead.last) person.lastName = lead.last;
  if (lead.email) person.emails = [{ value: lead.email }];
  if (lead.phone) person.phones = [{ value: lead.phone }];

  const where = String(lead.openHouse || '').replace(/\s+/g, ' ').trim();
  const description = [
    `Lead id: ${lead.id || ''}`,
    `Submitted: ${lead.at || ''}`,
    `Source: ${CHECKIN_SOURCE}`,
    ...(where ? [`Open house: ${where}`] : []),
    `Text consent: ${lead.okText ? 'yes' : 'no'}`,
  ].join('\n');
  const message = [
    CHECKIN_SOURCE,
    ...(where ? [`Open house: ${where}`] : []),
    'Visitor checked in only. No quiz answers.',
  ].join('\n');

  return {
    source: CHECKIN_SOURCE,
    system: SYSTEM_NAME,
    type: 'Visited Open House',
    message,
    description,
    person,
  };
}

/** Pure: quiz lead or open house check-in -> FUB events body. Does not read env or the network. */
export function buildFubEvent(lead) {
  if (isCheckinLead(lead)) return buildCheckinEvent(lead);
  const person = {
    firstName: lead.first || '',
    tags: tagsFor(lead),
  };
  if (lead.last) person.lastName = lead.last;
  if (lead.email) person.emails = [{ value: lead.email }];
  if (lead.phone) person.phones = [{ value: lead.phone }];

  const description = [
    `Lead id: ${lead.id || ''}`,
    `Submitted: ${lead.at || ''}`,
    `Email consent: ${lead.okEmail ? 'yes' : 'no'}`,
    `Text consent: ${lead.okText ? 'yes' : 'no'}`,
  ].join('\n');

  const event = {
    source: SOURCE_NAME,
    system: SYSTEM_NAME,
    type: lead.source === 'open-house' ? 'Visited Open House' : 'Registration',
    message: [...answerLines(lead), '', ...matchLines(lead)].join('\n'),
    description,
    person,
  };
  const propertySearch = propertySearchFor(lead);
  if (Object.keys(propertySearch).length) event.propertySearch = propertySearch;
  return event;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Seconds to wait before the single retry, or null when the response is final. */
function retryDelaySeconds(status, retryAfter) {
  if (status >= 500 && status <= 599) return 0;
  if (status !== 429) return null;
  if (retryAfter == null) return null;
  const raw = String(retryAfter).trim();
  if (!raw) return null;
  let seconds;
  if (/^\d+(\.\d+)?$/.test(raw)) seconds = Number(raw);
  else {
    const when = Date.parse(raw);
    if (Number.isNaN(when)) return null;
    seconds = Math.max(0, (when - Date.now()) / 1000);
  }
  return seconds <= 2 ? seconds : null;
}

function redact(text, secrets) {
  let s = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  for (const secret of secrets) {
    if (secret) s = s.split(secret).join('[redacted]');
  }
  return s;
}

/**
 * POST one event. Never throws.
 * 200 and 201 are success. 204 (archived source) is a failure.
 * One retry on 5xx, a network error or timeout, or 429 with Retry-After <= 2s.
 * 400, 401 and 403 are not retried.
 * Returns { ok, status, detail? } where status is the text after "Follow Up Boss: ".
 * detail is the redacted response body when a failed response had one.
 */
export async function sendToFub(event) {
  const key = String(env('FUB_API_KEY') || '').trim();
  if (!key) {
    const status = 'skipped (FUB_API_KEY not set)';
    console.log(`Follow Up Boss: ${status}`);
    return { ok: false, status };
  }
  const systemKey = String(env('FUB_SYSTEM_KEY') || '').trim();
  const headers = {
    Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`,
    'Content-Type': 'application/json',
    'X-System': SYSTEM_NAME,
  };
  if (systemKey) headers['X-System-Key'] = systemKey;

  let last = { ok: false, status: 'failed (network error)' };
  let detail = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    let response;
    try {
      response = await fetch(FUB_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const timedOut = err?.name === 'TimeoutError' || err?.name === 'AbortError';
      last = { ok: false, status: timedOut ? 'failed (timeout)' : 'failed (network error)' };
      detail = '';
      if (attempt === 0) {
        console.log(`Follow Up Boss: retrying after ${timedOut ? 'timeout' : 'network error'}`);
        continue;
      }
      break;
    }

    const statusCode = response.status;
    const raw = await response.text().catch(() => '');
    if (statusCode === 200 || statusCode === 201) {
      last = { ok: true, status: String(statusCode) };
      detail = '';
      break;
    }
    detail = raw;
    if (statusCode === 204) {
      last = { ok: false, status: 'failed 204 (source archived)' };
      break;
    }
    last = { ok: false, status: `failed ${statusCode}` };
    const wait = attempt === 0 ? retryDelaySeconds(statusCode, response.headers.get('retry-after')) : null;
    if (wait == null) break;
    console.log(`Follow Up Boss: retrying after ${statusCode}`);
    if (wait > 0) await sleep(wait * 1000);
  }

  console.log(`Follow Up Boss: ${last.status}`);
  if (!last.ok && detail) {
    const safe = redact(detail, [key, systemKey]);
    if (safe) {
      console.log(`Follow Up Boss detail: ${safe}`);
      last = { ...last, detail: safe };
    }
  }
  return last;
}

/**
 * The owner email is only a fallback. HTTP 200 and 201 (ok: true) mean
 * Follow Up Boss accepted the lead. A failure status, a timeout, a thrown
 * error, a missing result, and a missing FUB_API_KEY all need the email.
 * 204 is not acceptance: Follow Up Boss uses it when the source is archived.
 */
export function fubNeedsFallbackAlert(result) {
  return result?.ok !== true;
}

/** Status plus the redacted response body, for the fallback email. */
export function fubAlertError(result) {
  const status = String(result?.status || 'failed (no status)');
  const detail = String(result?.detail || '').trim();
  return detail ? `${status} - ${detail}` : status;
}
