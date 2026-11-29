// GET or POST /api/unsubscribe?e=..&t=..: one-click unsubscribe from match emails.
import { store, unsubToken, emailKey } from './lib/util.mjs';

const page = (msg) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title></head><body style="margin:0;background:#F5F4EF;font:17px/1.6 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1B2422"><div style="max-width:520px;margin:12vh auto;padding:28px;background:#fff;border:1px solid #E4E2DA;border-radius:18px"><h1 style="font:600 28px/1.15 Georgia,serif;margin:0 0 10px">${msg[0]}</h1><p style="margin:0;color:#5B6461">${msg[1]}</p></div></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });

export default async (req) => {
  const u = new URL(req.url), e = u.searchParams.get('e') || '', t = u.searchParams.get('t') || '';
  if (!e || t !== unsubToken(e)) return page(['Link not recognized', 'Reply to any email from Jordan with "unsubscribe" and he will remove you right away.']);
  // GET shows a confirm button (email scanners open links); POST does the unsubscribe (also one-click from Gmail/Apple Mail).
  if (req.method !== 'POST') return page(['Unsubscribe?', `Stop home match emails to ${e.replace(/[<>&"]/g, '')}?<form method="post" style="margin-top:18px"><button style="min-height:48px;padding:0 24px;border:0;border-radius:999px;background:#1E4A42;color:#fff;font:600 16px system-ui;cursor:pointer">Unsubscribe</button></form>`]);
  await store().setJSON(`unsub/${emailKey(e)}`, { at: new Date().toISOString() });
  return page(['You’re unsubscribed', 'You won’t get any more home match emails. Thanks for stopping by!']);
};

export const config = { path: '/api/unsubscribe' };
