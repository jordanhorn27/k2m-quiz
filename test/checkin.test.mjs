import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCheckin, CHECKIN_SOURCE, isCheckinLead } from '../netlify/functions/lib/checkin.mjs';

describe('open house check-in', () => {
  test('accepts name, email, and phone', () => {
    const r = parseCheckin({
      name: 'TEST Check-in (delete me)',
      email: 'test+checkin@keys2monterey.com',
      phone: '831-250-9759',
      okText: true,
    });
    assert.equal(r.error, undefined);
    assert.equal(r.first, 'TEST');
    assert.equal(r.last, 'Check-in (delete me)');
    assert.equal(r.name, 'TEST Check-in (delete me)');
    assert.equal(r.email, 'test+checkin@keys2monterey.com');
    assert.equal(r.phone, '831-250-9759');
    assert.equal(r.okText, true);
  });

  test('requires a name, a valid email, and a 10-digit phone', () => {
    assert.ok(parseCheckin({ email: 'a@b.co', phone: '8312509759' }).error);
    assert.ok(parseCheckin({ name: 'Ada', phone: '8312509759' }).error);
    assert.ok(parseCheckin({ name: 'Ada', email: 'ada@example.com', phone: '831' }).error);
    assert.ok(parseCheckin({ name: 'Ada', email: 'not-an-email', phone: '831-250-9759' }).error);
    assert.ok(parseCheckin({ name: '   ', email: 'ada@example.com', phone: '831-250-9759' }).error);
    assert.ok(parseCheckin({ name: 'Ada', email: 'ada@example.com', phone: '555-0100' }).error);
  });

  test('keeps a single-word name and a formatted phone', () => {
    const r = parseCheckin({ name: 'Jordan', email: 'jordan@keys2monterey.com', phone: '(831) 250-9759' });
    assert.equal(r.first, 'Jordan');
    assert.equal(r.last, '');
    assert.equal(r.phone, '(831) 250-9759');
    assert.equal(r.phone.replace(/\D/g, '').length >= 10, true);
  });

  test('text consent is recorded only when the box is checked', () => {
    const base = { name: 'Ada Lovelace', email: 'ada@example.com', phone: '831-555-0100' };
    assert.equal(parseCheckin(base).okText, false);
    assert.equal(parseCheckin({ ...base, okText: false }).okText, false);
    assert.equal(parseCheckin({ ...base, okText: 'yes' }).okText, false);
    assert.equal(parseCheckin({ ...base, okText: true }).okText, true);
  });

  test('a quiz lead is not a check-in', () => {
    assert.equal(CHECKIN_SOURCE, 'Open House Check-in');
    assert.equal(isCheckinLead({ source: 'open-house' }), false);
    assert.equal(isCheckinLead({ source: 'web', kind: 'quiz' }), false);
    assert.equal(isCheckinLead(null), false);
    assert.equal(isCheckinLead({ kind: 'check-in' }), true);
    assert.equal(isCheckinLead({ source: CHECKIN_SOURCE }), true);
  });
});
