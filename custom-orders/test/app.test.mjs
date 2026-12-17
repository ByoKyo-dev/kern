import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quote } from '../src/pricing.js';
import { checkArt, storedName } from '../src/files.js';
import { handleSubmit } from '../src/index.js';
import { resetTokenCache } from '../src/shopify.js';

const PNG = new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3]);
const env = { SHOPIFY_STORE_DOMAIN: 'kern-test.myshopify.com', ALLOWED_ORIGINS: 'https://kern.test', NOTIFY_EMAIL: 'me@x.com', SHOPIFY_CLIENT_ID: 'id', SHOPIFY_CLIENT_SECRET: 's', TURNSTILE_SECRET_KEY: 't', RESEND_API_KEY: 'r' };

test('prices match the design table', () => {
  assert.equal(quote({ shape: 'Die-cut', size: '3 in', qty: '100', finish: 'Gloss' }).quote.total, 155);
  assert.equal(quote({ shape: 'Die-cut', size: '2 in', qty: '20', finish: 'Matte', premask: true }).quote.total, 52);
  assert.equal(quote({ shape: 'Die-cut', size: '4 in', qty: '1000', finish: 'Gloss', premask: true }).quote.total, 1230);
  assert.equal(quote({ shape: 'Kiss-cut', size: '3 in', qty: '50', finish: 'Gloss', premask: true }).quote.premask, false);
  assert.equal(quote({ shape: 'Die-cut', size: '5 in', qty: '100', finish: 'Gloss' }).ok, false);
  assert.equal(quote({ shape: 'Die-cut', size: '3 in', qty: '7', finish: 'Gloss' }).ok, false);
  assert.equal(quote({ shape: 'Die-cut', size: '3 in', qty: '100', finish: 'Holographic' }).ok, false);
});

test('art checks the real file type', () => {
  assert.equal(checkArt(PNG, 'a.png').mimeType, 'image/png');
  assert.equal(checkArt(new TextEncoder().encode('<svg xmlns="x"></svg>')).ext, 'svg');
  assert.equal(checkArt(new TextEncoder().encode('%PDF-1.7'), 'logo.ai').ext, 'ai');
  assert.equal(checkArt(new TextEncoder().encode('MZ...'), 'evil.png').ok, false);
  assert.equal(storedName('R-ABC', '../my art!!.PNG', 'png'), 'KERN-R-ABC-my-art.png');
});

function mockFetch(log, { draftFails = false, human = true } = {}) {
  return async (url, init = {}) => {
    const u = String(url); log.push(u);
    const ok = (b) => new Response(JSON.stringify(b), { status: 200 });
    if (u.includes('turnstile')) return ok({ success: human });
    if (u.endsWith('/oauth/access_token')) return ok({ access_token: 'tok', expires_in: 86399 });
    if (u.includes('upload.test')) return new Response(null, { status: 204 });
    if (u.includes('resend')) { log.email = JSON.parse(init.body); return ok({ id: 'e1' }); }
    const body = JSON.parse(init.body);
    if (body.query.includes('stagedUploadsCreate')) return ok({ data: { stagedUploadsCreate: { stagedTargets: [{ url: 'https://upload.test', resourceUrl: 'https://upload.test/r', parameters: [{ name: 'key', value: 'k' }] }], userErrors: [] } } });
    if (body.query.includes('fileCreate')) return ok({ data: { fileCreate: { files: [{ id: 'gid://shopify/GenericFile/1', fileStatus: 'UPLOADED' }], userErrors: [] } } });
    if (body.query.includes('node(id')) return ok({ data: { node: { url: 'https://cdn.shopify.com/art.png', fileStatus: 'READY' } } });
    if (body.query.includes('draftOrderCreate')) {
      log.draft = body.variables.input;
      if (draftFails) return ok({ data: { draftOrderCreate: { draftOrder: null, userErrors: [{ message: 'nope' }] } } });
      return ok({ data: { draftOrderCreate: { draftOrder: { id: 'gid://shopify/DraftOrder/9', name: '#D1', legacyResourceId: '9' }, userErrors: [] } } });
    }
    throw new Error('unexpected ' + u);
  };
}

function req(fields, origin = 'https://kern.test') {
  const f = new FormData();
  const all = { name: 'Ana', email: 'ana@example.com', agree: 'true', shape: 'Die-cut', size: '3 in', qty: '100', finish: 'Gloss', premask: 'true', 'cf-turnstile-response': 'ok', ...fields };
  for (const [k, v] of Object.entries(all)) if (v !== undefined) f.append(k, v);
  if (fields.art !== null) f.append('art', new Blob([PNG], { type: 'image/png' }), 'smile.png');
  return new Request('https://w.test/custom-request', { method: 'POST', body: f, headers: { Origin: origin } });
}

test('a good request makes a draft order and emails you', async () => {
  resetTokenCache(); const log = [];
  const res = await handleSubmit(req({ total: '0.01' }), env, { fetch: mockFetch(log), sleep: async () => {} });
  const out = await res.json();
  assert.equal(res.status, 200); assert.match(out.requestId, /^R-/);
  assert.equal(log.draft.lineItems[0].originalUnitPriceWithCurrency.amount, '155.00');
  assert.equal(log.draft.lineItems[1].originalUnitPriceWithCurrency.amount, '15.00');
  assert.deepEqual(log.draft.tags, ['custom-request', 'needs-approval']);
  assert.equal(log.email.to[0], 'me@x.com');
  assert.match(log.email.subject, /\$170\.00/);
  assert.match(log.email.html, /admin\.shopify\.com\/store\/kern-test\/draft_orders\/9/);
});

test('refuses other sites, bots, and missing fields', async () => {
  const run = async (r, o) => { resetTokenCache(); const log = []; const res = await handleSubmit(r, env, { fetch: mockFetch(log, o), sleep: async () => {} }); return { res, body: await res.json(), log }; };
  assert.equal((await run(req({}, 'https://evil.test'))).res.status, 403);
  assert.equal((await run(req({}), { human: false })).res.status, 400);
  const pot = await run(req({ company: 'spam inc' }));
  assert.equal(pot.res.status, 200); assert.equal(pot.log.draft, undefined);
  assert.equal((await run(req({ agree: undefined }))).body.error, 'Please agree to the Custom order agreement.');
  assert.equal((await run(req({ name: ' ' }))).res.status, 400);
  assert.equal((await run(req({ art: null }))).res.status, 400);
});

test('if the draft fails you still get the email', async () => {
  resetTokenCache(); const log = [];
  const res = await handleSubmit(req({}), env, { fetch: mockFetch(log, { draftFails: true }), sleep: async () => {} });
  assert.equal(res.status, 200);
  assert.match(log.email.subject, /Needs a manual draft/);
});
