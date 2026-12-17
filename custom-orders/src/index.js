// KERN custom orders — a Cloudflare Worker.
// The Custom page on the KERN store posts each request here. The Worker:
//   1. checks it's a real person (Cloudflare Turnstile, rate limit, honeypot)
//   2. checks the fields and the art file, and recalculates the price
//   3. uploads the art to Shopify Files
//   4. creates a draft order tagged "needs-approval" (nothing is charged)
//   5. emails you the request with links to the art and the draft order
// You approve by pressing Send invoice on the draft order in Shopify admin.

import { quote } from './pricing.js';
import { checkArt, storedName } from './files.js';
import { uploadArt, createDraftOrder } from './shopify.js';
import { buildEmail, sendEmail } from './email.js';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

function cors(env, origin) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const h = { Vary: 'Origin' };
  if (origin && allowed.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return { headers: h, ok: !!h['Access-Control-Allow-Origin'] };
}

const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export function newRequestId() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(6));
  return 'R-' + Array.from(b, (x) => abc[x % abc.length]).join('');
}

async function verifyTurnstile(env, token, ip, fetchFn) {
  if (!token) return false;
  const res = await fetchFn('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: token, ...(ip ? { remoteip: ip } : {}) }),
  });
  const data = await res.json();
  return data.success === true;
}

export async function handleSubmit(request, env, deps = {}) {
  const fetchFn = deps.fetch || fetch;
  const origin = request.headers.get('Origin');
  const c = cors(env, origin);
  if (!c.ok) return json({ ok: false, error: 'Not allowed.' }, 403, c.headers);

  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (env.SUBMIT_LIMITER) {
    const { success } = await env.SUBMIT_LIMITER.limit({ key: ip || 'unknown' });
    if (!success) return json({ ok: false, error: 'Too many requests. Try again in a minute.' }, 429, c.headers);
  }

  const len = Number(request.headers.get('Content-Length') || 0);
  if (len > 21 * 1024 * 1024) return json({ ok: false, error: 'Art files can be up to 20 MB.' }, 413, c.headers);

  let form;
  try { form = await request.formData(); } catch { return json({ ok: false, error: 'Something went wrong sending your request. Try again.' }, 400, c.headers); }
  const field = (k, max) => String(form.get(k) ?? '').trim().slice(0, max);

  // Honeypot: a hidden field people never see. Bots fill it in.
  if (field('company', 200)) return json({ ok: true, requestId: newRequestId() }, 200, c.headers);

  if (!(await verifyTurnstile(env, field('cf-turnstile-response', 4096), ip, fetchFn))) {
    return json({ ok: false, error: 'Please confirm you are human and try again.' }, 400, c.headers);
  }

  const name = field('name', 100);
  const email = field('email', 254).toLowerCase();
  const desc = field('desc', 1000);
  if (!name) return json({ ok: false, error: 'Add your name so we know who the order is for.' }, 400, c.headers);
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: 'Add an email so we can send your order updates.' }, 400, c.headers);
  if (form.get('agree') !== 'true') return json({ ok: false, error: 'Please agree to the Custom order agreement.' }, 400, c.headers);

  const q = quote({ shape: field('shape', 20), size: field('size', 10), qty: field('qty', 10), finish: field('finish', 10), premask: form.get('premask') === 'true' });
  if (!q.ok) return json({ ok: false, error: q.error }, 400, c.headers);

  const file = form.get('art');
  if (!file || typeof file === 'string') return json({ ok: false, error: 'Upload your art in step 01 first.' }, 400, c.headers);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const art = checkArt(bytes, file.name);
  if (!art.ok) return json({ ok: false, error: art.error }, 400, c.headers);

  const requestId = newRequestId();
  const filename = storedName(requestId, file.name, art.ext);

  let uploaded;
  try {
    uploaded = await uploadArt(env, { bytes, filename, mimeType: art.mimeType }, fetchFn, deps.sleep);
  } catch (e) {
    console.error('upload', e);
    return json({ ok: false, error: 'We could not receive your art just now. Try again in a few minutes.' }, 502, c.headers);
  }

  // From here the art is safe in Shopify, so the customer's request is never lost:
  // if the draft order fails, you still get an email with everything in it.
  let draft;
  try {
    draft = await createDraftOrder(env, { requestId, name, email, desc, quote: q.quote, art: uploaded }, fetchFn);
  } catch (e) {
    console.error('draft', e);
    draft = { name: 'not created', adminUrl: `https://admin.shopify.com/store/${env.SHOPIFY_STORE_DOMAIN.replace('.myshopify.com', '')}/draft_orders/new`, error: String(e.message || e) };
  }

  try {
    const msg = buildEmail({ requestId, name, email, desc, quote: q.quote, art: uploaded, draft, originalName: file.name });
    if (draft.error) { msg.subject = '[Needs a manual draft] ' + msg.subject; msg.text += `\n\nThe draft order could not be created: ${draft.error}`; }
    await sendEmail(env, { ...msg, replyTo: email }, fetchFn);
  } catch (e) {
    console.error('email', e); // The draft order still exists, tagged needs-approval.
  }

  return json({ ok: true, requestId }, 200, c.headers);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok');
    if (url.pathname !== '/custom-request') return new Response('Not found', { status: 404 });
    if (request.method === 'OPTIONS') {
      const c = cors(env, request.headers.get('Origin'));
      return new Response(null, { status: c.ok ? 204 : 403, headers: c.headers });
    }
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
    return handleSubmit(request, env);
  },
};
