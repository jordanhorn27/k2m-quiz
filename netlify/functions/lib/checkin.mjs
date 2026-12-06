// Open house check-in: visitors who skip the quiz. Same lead store and Follow Up Boss path.

export const CHECKIN_SOURCE = 'Open House Check-in';

export function isCheckinLead(lead) {
  return !!lead && (lead.kind === 'check-in' || lead.source === CHECKIN_SOURCE);
}

const clip = (v, n) => String(v ?? '').replace(/[<>]/g, '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, n);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Normalize a check-in body. Returns { error } or the fields to store. */
export function parseCheckin(b = {}) {
  const rawName = clip(b.name || [b.first, b.last].filter(Boolean).join(' '), 80);
  const parts = rawName.split(' ').filter(Boolean);
  const first = (parts[0] || '').slice(0, 40);
  const last = parts.slice(1).join(' ').slice(0, 40);
  const email = String(b.email || '').trim().slice(0, 120);
  const phone = String(b.phone || '').replace(/[^\d+()\-. ]/g, '').trim().slice(0, 20);
  const digits = phone.replace(/\D/g, '');
  if (!first || !EMAIL.test(email) || digits.length < 10) {
    return { error: 'Please check your name, email, and phone.' };
  }
  return {
    first,
    last,
    name: [first, last].filter(Boolean).join(' '),
    email,
    phone,
    okText: b.okText === true,
  };
}
