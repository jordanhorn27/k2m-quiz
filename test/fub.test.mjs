import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFubEvent, sendToFub, fubNeedsFallbackAlert, fubAlertError } from '../netlify/functions/lib/fub.mjs';
import { renderLeadAlert, renderFubFailureAlert } from '../netlify/functions/lib/email.mjs';
import { PRICES, Q } from '../public/shared.js';

const KEY = 'test-fub-key';
const SYSTEM_KEY = 'test-system-key';

function lead(over = {}) {
  return {
    id: '1700000000000-abc123',
    at: '2026-12-05T01:20:00.000Z',
    source: 'web',
    first: 'Ada',
    last: 'Lovelace',
    name: 'Ada Lovelace',
    email: 'ada@example.com',
    phone: '831-555-0100',
    okEmail: true,
    okText: true,
    answers: {
      areas: ['Pacific Grove'],
      beds: 3,
      baths: 2,
      cond: 'any',
      out: 'yard',
      lot: 'big',
      when: 'now',
      agent: 'no',
      price: 2,
    },
    priceLabel: PRICES[2][0],
    matches: [
      { title: 'Craftsman cottage near the rec trail', area: 'Pacific Grove', price: 1495000, score: 100 },
      { title: 'Skyline Forest home with bay peeks', area: 'Monterey', price: 1725000, score: 72 },
    ],
    relaxed: false,
    ...over,
    answers: { ...{
      areas: ['Pacific Grove'], beds: 3, baths: 2, cond: 'any', out: 'yard', lot: 'big', when: 'now', agent: 'no', price: 2,
    }, ...(over.answers || {}) },
  };
}

function option(k, v) {
  return Q.find(q => q.k === k).o.find(o => String(o[0]) === String(v))[1];
}

describe('Follow Up Boss', { concurrency: false }, () => {
  const envPrev = {};
  const origFetch = globalThis.fetch;
  const origTimeout = AbortSignal.timeout;
  const realLog = console.log;
  let calls;
  let logs;
  let timeoutMs;

  function setEnv(vars) {
    for (const [k, v] of Object.entries(vars)) {
      if (!(k in envPrev)) envPrev[k] = process.env[k];
      if (v == null) delete process.env[k];
      else process.env[k] = v;
    }
  }

  function restoreEnv() {
    for (const [k, v] of Object.entries(envPrev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  test.beforeEach(() => {
    calls = [];
    logs = [];
    timeoutMs = undefined;
    console.log = (...args) => logs.push(args.map(String).join(' '));
    AbortSignal.timeout = ms => {
      timeoutMs = ms;
      return new AbortController().signal;
    };
    setEnv({ FUB_API_KEY: KEY, FUB_SYSTEM_KEY: null });
  });

  test.afterEach(() => {
    globalThis.fetch = origFetch;
    AbortSignal.timeout = origTimeout;
    console.log = realLog;
    restoreEnv();
  });

  function mockFetch(handler) {
    globalThis.fetch = async (url, init) => {
      const call = { url, init, body: init?.body ? JSON.parse(init.body) : null };
      calls.push(call);
      const out = await handler(calls.length, call);
      if (out instanceof Response) return out;
      const { status = 201, body = '', headers = {} } = out || {};
      // 204 cannot carry a body. Fetch rejects Response(body, { status: 204 }).
      const nullBody = status === 204 || status === 205 || status === 304;
      return new Response(nullBody ? null : body, { status, headers });
    };
  }

  test('buildFubEvent maps a web lead onto documented event fields', () => {
    const event = buildFubEvent(lead());
    assert.equal(event.source, 'Keys2Monterey Home Match Quiz');
    assert.equal(event.system, 'K2M Quiz');
    assert.equal(event.type, 'Registration');
    assert.equal(event.person.firstName, 'Ada');
    assert.equal(event.person.lastName, 'Lovelace');
    assert.deepEqual(event.person.emails, [{ value: 'ada@example.com' }]);
    assert.deepEqual(event.person.phones, [{ value: '831-555-0100' }]);
    assert.deepEqual(event.person.tags, [
      'K2M Quiz',
      'Pacific Grove',
      PRICES[2][0],
      option('when', 'now'),
      'Has agent: no',
      'Email consent: yes',
      'Text consent: yes',
    ]);
    assert.equal(event.description, [
      'Lead id: 1700000000000-abc123',
      'Submitted: 2026-12-05T01:20:00.000Z',
      'Email consent: yes',
      'Text consent: yes',
    ].join('\n'));
    const answers = event.message.split('\n').slice(0, 8);
    assert.equal(Q.length, 8);
    assert.deepEqual(answers, [
      'Area: Pacific Grove',
      `Bedrooms: ${option('beds', 3)}`,
      `Bathrooms: ${option('baths', 2)}`,
      `Outdoor space: ${option('out', 'yard')}`,
      `Lot size: ${option('lot', 'big')}`,
      `Timeframe: ${option('when', 'now')}`,
      `Has an agent: ${option('agent', 'no')}`,
      `Price range: ${PRICES[2][0]}`,
    ]);
    assert.match(event.message, /Top matches:\n1\. Craftsman cottage near the rec trail \(Pacific Grove\) \$1,495,000 - 100% match\n2\. Skyline Forest home with bay peeks \(Monterey\) \$1,725,000 - 72% match/);
    assert.deepEqual(event.propertySearch, {
      minPrice: 1000000,
      maxPrice: 1500000,
      minBedrooms: 3,
      minBathrooms: 2,
      city: 'Pacific Grove',
    });
    assert.equal(event.property, undefined);
    assert.equal(event.campaign, undefined);
    assert.equal(event.occurredAt, undefined);
    assert.equal(event.person.phones[0].type, undefined);
  });

  test('open-house kiosk leads use Visited Open House and omit a blank phone', () => {
    const event = buildFubEvent(lead({
      source: 'open-house',
      phone: '',
      last: '',
      okText: false,
      okEmail: true,
    }));
    assert.equal(event.type, 'Visited Open House');
    assert.equal(event.person.lastName, undefined);
    assert.equal(event.person.phones, undefined);
    assert.ok(event.person.tags.includes('Text consent: no'));
    assert.ok(event.person.tags.includes('Email consent: yes'));
    assert.match(event.description, /Text consent: no/);
  });

  test('city is set only when exactly one area was picked', () => {
    const one = buildFubEvent(lead({ answers: { areas: ['Seaside / Sand City'] } }));
    assert.equal(one.propertySearch.city, 'Seaside / Sand City');
    assert.ok(one.person.tags.includes('Seaside / Sand City'));

    const many = buildFubEvent(lead({ answers: { areas: ['Monterey', 'Carmel', 'Marina'] } }));
    assert.equal(many.propertySearch.city, undefined);
    assert.ok(many.person.tags.includes('Monterey'));
    assert.ok(many.person.tags.includes('Carmel'));
    assert.ok(many.person.tags.includes('Marina'));
    assert.match(many.message, /Area: Monterey, Carmel, Marina/);

    const anywhere = buildFubEvent(lead({ answers: { areas: ['any'] } }));
    assert.equal(anywhere.propertySearch.city, undefined);
    assert.ok(anywhere.person.tags.includes('Open to anywhere'));
    assert.match(anywhere.message, /Area: Open to anywhere/);
  });

  test('price range uses min and max, and drops the open-ended sentinel', () => {
    const under = buildFubEvent(lead({ answers: { price: 0 }, priceLabel: PRICES[0][0] }));
    assert.equal(under.propertySearch.minPrice, 0);
    assert.equal(under.propertySearch.maxPrice, 700000);
    assert.ok(under.person.tags.includes(PRICES[0][0]));

    const top = buildFubEvent(lead({ answers: { price: 6 }, priceLabel: PRICES[6][0] }));
    assert.equal(top.propertySearch.minPrice, 7000000);
    assert.equal(top.propertySearch.maxPrice, undefined);
    assert.match(top.message, /Closest matches:|Top matches:/);
  });

  test('closest matches are labeled when the search was relaxed', () => {
    const event = buildFubEvent(lead({ relaxed: true, matches: [] }));
    assert.match(event.message, /Closest matches:\nNone/);
  });

  test('other sources stay Registration', () => {
    for (const source of ['web', 'website', 'youtube']) {
      assert.equal(buildFubEvent(lead({ source })).type, 'Registration');
    }
  });

  test('owner alert gains a Follow Up Boss status line', () => {
    const L = lead();
    const withFub = renderLeadAlert(L, 'sent', 'https://quiz.example/admin', '201');
    assert.match(withFub.text, /Match email: sent\nFollow Up Boss: 201\n\nDashboard: https:\/\/quiz\.example\/admin/);
    assert.match(withFub.html, /Follow Up Boss: 201/);
    assert.match(withFub.text, /Email: ada@example.com/);
    const without = renderLeadAlert(L, 'sent', 'https://quiz.example/admin');
    assert.equal(without.text.includes('Follow Up Boss'), false);
    assert.match(without.text, /Match email: sent/);
  });

  test('skips the request when FUB_API_KEY is missing and does not log a key', async () => {
    setEnv({ FUB_API_KEY: null });
    mockFetch(() => ({ status: 201 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: false, status: 'skipped (FUB_API_KEY not set)' });
    assert.equal(calls.length, 0);
    assert.deepEqual(logs, ['Follow Up Boss: skipped (FUB_API_KEY not set)']);
  });

  test('skips a blank API key', async () => {
    setEnv({ FUB_API_KEY: '   ' });
    mockFetch(() => ({ status: 201 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'skipped (FUB_API_KEY not set)');
    assert.equal(calls.length, 0);
  });

  test('sends basic auth, X-System, and the event, with a 5s timeout', async () => {
    mockFetch(() => ({ status: 201, body: '{"id":1}' }));
    const event = buildFubEvent(lead());
    const result = await sendToFub(event);
    assert.deepEqual(result, { ok: true, status: '201' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.followupboss.com/v1/events');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
    assert.equal(calls[0].init.headers['X-System'], 'K2M Quiz');
    assert.equal(calls[0].init.headers['X-System-Key'], undefined);
    assert.equal(timeoutMs, 5000);
    const decoded = Buffer.from(calls[0].init.headers.Authorization.replace(/^Basic /, ''), 'base64').toString();
    assert.equal(decoded, `${KEY}:`);
    assert.deepEqual(calls[0].body, event);
    assert.equal(JSON.stringify(calls).includes(KEY), false);
    assert.equal(logs.join('\n').includes(KEY), false);
    assert.deepEqual(logs, ['Follow Up Boss: 201']);
  });

  test('sends X-System-Key only when FUB_SYSTEM_KEY is set', async () => {
    setEnv({ FUB_SYSTEM_KEY: SYSTEM_KEY });
    mockFetch(() => ({ status: 200 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '200' });
    assert.equal(calls[0].init.headers['X-System-Key'], SYSTEM_KEY);
    assert.equal(logs.join('\n').includes(SYSTEM_KEY), false);
    assert.equal(logs.join('\n').includes(KEY), false);
  });

  test('200 updates an existing person and is success', async () => {
    mockFetch(() => ({ status: 200, body: '{"id":9}' }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.ok, true);
    assert.equal(result.status, '200');
    assert.equal(calls.length, 1);
  });

  test('204 archived source is a failure with no retry', async () => {
    mockFetch(() => ({ status: 204 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: false, status: 'failed 204 (source archived)' });
    assert.equal(calls.length, 1);
    assert.equal(logs.at(-1), 'Follow Up Boss: failed 204 (source archived)');
  });

  for (const status of [400, 401, 403]) {
    test(`${status} fails with no retry`, async () => {
      mockFetch(() => ({ status, body: `nope ${KEY}` }));
      const result = await sendToFub(buildFubEvent(lead()));
      assert.deepEqual(result, { ok: false, status: `failed ${status}`, detail: 'nope [redacted]' });
      assert.equal(calls.length, 1);
      const joined = logs.join('\n');
      assert.equal(joined.includes(KEY), false);
      assert.match(joined, /\[redacted\]/);
    });
  }

  test('404 is not retried', async () => {
    mockFetch(() => ({ status: 404, body: '{"error":"not found"}' }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'failed 404');
    assert.equal(calls.length, 1);
  });

  test('retries a 5xx once and keeps the second result', async () => {
    mockFetch(n => ({ status: n === 1 ? 503 : 201 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '201' });
    assert.equal(calls.length, 2);
    assert.ok(logs.includes('Follow Up Boss: retrying after 503'));
  });

  test('a second 5xx is the final failure', async () => {
    mockFetch(() => ({ status: 500, body: 'down' }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: false, status: 'failed 500', detail: 'down' });
    assert.equal(calls.length, 2);
  });

  test('retries a network error once', async () => {
    mockFetch(n => {
      if (n === 1) throw new TypeError('fetch failed');
      return { status: 201 };
    });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '201' });
    assert.equal(calls.length, 2);
    assert.ok(logs.includes('Follow Up Boss: retrying after network error'));
  });

  test('two network errors fail without a third attempt', async () => {
    mockFetch(() => { throw new TypeError('fetch failed'); });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: false, status: 'failed (network error)' });
    assert.equal(calls.length, 2);
    assert.equal(logs.join('\n').includes(KEY), false);
  });

  test('retries a timeout once', async () => {
    mockFetch(n => {
      if (n === 1) throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
      return { status: 200 };
    });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '200' });
    assert.equal(calls.length, 2);
    assert.ok(logs.includes('Follow Up Boss: retrying after timeout'));
  });

  test('two timeouts fail', async () => {
    mockFetch(() => { throw Object.assign(new Error('timed out'), { name: 'AbortError' }); });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'failed (timeout)');
    assert.equal(calls.length, 2);
  });

  test('retries 429 when Retry-After is 0', async () => {
    mockFetch(n => n === 1 ? { status: 429, headers: { 'retry-after': '0' } } : { status: 201 });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '201' });
    assert.equal(calls.length, 2);
  });

  test('retries 429 when Retry-After is 2 seconds', async () => {
    mockFetch(n => n === 1 ? { status: 429, headers: { 'retry-after': '2' } } : { status: 201 });
    const started = Date.now();
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: true, status: '201' });
    assert.equal(calls.length, 2);
    assert.ok(Date.now() - started >= 1900);
  });

  test('does not retry 429 when Retry-After is over 2 seconds', async () => {
    mockFetch(() => ({ status: 429, headers: { 'retry-after': '3' } }));
    const started = Date.now();
    const result = await sendToFub(buildFubEvent(lead()));
    assert.deepEqual(result, { ok: false, status: 'failed 429' });
    assert.equal(calls.length, 1);
    assert.ok(Date.now() - started < 1000);
  });

  test('does not retry 429 when Retry-After is missing', async () => {
    mockFetch(() => ({ status: 429 }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'failed 429');
    assert.equal(calls.length, 1);
  });

  test('retries 429 when Retry-After is a date within 2 seconds', async () => {
    const when = new Date(Date.now() + 300).toUTCString();
    mockFetch(n => n === 1 ? { status: 429, headers: { 'retry-after': when } } : { status: 201 });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, '201');
    assert.equal(calls.length, 2);
  });

  test('does not retry 429 when the Retry-After date is further out', async () => {
    const when = new Date(Date.now() + 10000).toUTCString();
    mockFetch(() => ({ status: 429, headers: { 'retry-after': when } }));
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'failed 429');
    assert.equal(calls.length, 1);
  });

  test('owner alert is skipped only when Follow Up Boss accepts the lead', () => {
    const L = lead();
    assert.equal(fubNeedsFallbackAlert({ ok: true, status: '200' }), false);
    assert.equal(fubNeedsFallbackAlert({ ok: true, status: '201' }), false);
    assert.equal(fubAlertError({ ok: true, status: '201' }), '201');

    const failures = [
      { ok: false, status: 'skipped (FUB_API_KEY not set)' },
      { ok: false, status: 'failed (timeout)' },
      { ok: false, status: 'failed (network error)' },
      { ok: false, status: 'failed 204 (source archived)' },
      { ok: false, status: 'failed 401', detail: 'unauthorized' },
      { ok: false, status: 'failed (unexpected error: boom)' },
    ];
    for (const result of failures) {
      assert.equal(fubNeedsFallbackAlert(result), true, result.status);
      const error = fubAlertError(result);
      if (result.detail) assert.equal(error, `${result.status} - ${result.detail}`);
      else assert.equal(error, result.status);
      const alert = renderFubFailureAlert(L, 'sent', 'https://quiz.example/admin', error);
      assert.equal(alert.subject, `Follow Up Boss failed - new lead: ${L.name} · ${L.priceLabel}`);
      assert.match(alert.text, new RegExp(`Follow Up Boss: ${error.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
      assert.match(alert.html, /Follow Up Boss:/);
    }
    assert.equal(fubNeedsFallbackAlert(null), true);
    assert.equal(fubNeedsFallbackAlert(undefined), true);
    const missing = renderFubFailureAlert(L, 'sent', 'https://quiz.example/admin');
    assert.match(missing.text, /Follow Up Boss: failed \(no status\)/);
  });

  test('a 429 retry that then returns 400 stops', async () => {
    mockFetch(n => n === 1 ? { status: 429, headers: { 'retry-after': '0' } } : { status: 400, body: 'bad' });
    const result = await sendToFub(buildFubEvent(lead()));
    assert.equal(result.status, 'failed 400');
    assert.equal(calls.length, 2);
  });

  test('open house check-in is tagged apart from quiz leads', () => {
    const event = buildFubEvent({
      kind: 'check-in',
      source: 'Open House Check-in',
      id: '1700000000000-abc123',
      at: '2026-12-06T18:00:00.000Z',
      first: 'TEST',
      last: 'Check-in (delete me)',
      email: 'test+checkin@keys2monterey.com',
      phone: '831-250-9759',
      okText: false,
      openHouse: '25 Ocean View Blvd, Pacific Grove',
    });
    assert.equal(event.source, 'Open House Check-in');
    assert.equal(event.system, 'K2M Quiz');
    assert.equal(event.type, 'Visited Open House');
    assert.equal(event.person.firstName, 'TEST');
    assert.equal(event.person.lastName, 'Check-in (delete me)');
    assert.deepEqual(event.person.emails, [{ value: 'test+checkin@keys2monterey.com' }]);
    assert.deepEqual(event.person.phones, [{ value: '831-250-9759' }]);
    assert.deepEqual(event.person.tags, [
      'Open House Check-in',
      '25 Ocean View Blvd, Pacific Grove',
      'Text consent: no',
    ]);
    assert.equal(event.message, [
      'Open House Check-in',
      'Open house: 25 Ocean View Blvd, Pacific Grove',
      'Visitor checked in only. No quiz answers.',
    ].join('\n'));
    assert.equal(event.message.includes('Bedrooms'), false);
    assert.equal(event.propertySearch, undefined);
    assert.match(event.description, /Source: Open House Check-in/);
    assert.match(event.description, /Open house: 25 Ocean View Blvd, Pacific Grove/);
    assert.match(event.description, /Text consent: no/);
  });

  test('check-in without an open house omits a blank address', () => {
    const event = buildFubEvent({
      kind: 'check-in',
      first: 'Ada',
      email: 'ada@example.com',
      phone: '8315550100',
      okText: true,
      openHouse: '   ',
    });
    assert.deepEqual(event.person.tags, ['Open House Check-in', 'Text consent: yes']);
    assert.equal(event.message.includes('Open house:'), false);
    assert.equal(event.description.includes('Open house:'), false);
    assert.equal(event.person.lastName, undefined);
  });

  test('check-in owner alert names the check-in and the open house', () => {
    const L = {
      kind: 'check-in',
      source: 'Open House Check-in',
      name: 'TEST Check-in (delete me)',
      email: 'test+checkin@keys2monterey.com',
      phone: '831-250-9759',
      okText: false,
      openHouse: '25 Ocean View Blvd',
    };
    const alert = renderFubFailureAlert(L, 'not sent (open house check-in)', 'https://quiz.example/admin', 'skipped (FUB_API_KEY not set)');
    assert.equal(alert.subject, 'Follow Up Boss failed - open house check-in: TEST Check-in (delete me)');
    assert.match(alert.text, /New Open House Check-in: TEST Check-in \(delete me\)/);
    assert.match(alert.text, /Phone: 831-250-9759/);
    assert.match(alert.text, /Open house: 25 Ocean View Blvd/);
    assert.match(alert.text, /Follow Up Boss: skipped \(FUB_API_KEY not set\)/);
    assert.match(alert.text, /Dashboard: https:\/\/quiz\.example\/admin/);
    assert.equal(alert.text.includes('Has an agent'), false);
    assert.equal(alert.text.includes('Matches sent'), false);
  });
});
