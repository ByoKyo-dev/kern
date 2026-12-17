// Talks to the KERN Shopify store with the Admin GraphQL API.
// Auth: the client credentials grant for a Dev Dashboard app installed on
// your own store. Tokens last 24 hours; we cache one per Worker instance.

const API_VERSION = '2026-01';
let cached = null; // { token, expires }

export async function getToken(env, fetchFn = fetch) {
  if (cached && cached.expires > Date.now() + 60_000) return cached.token;
  const res = await fetchFn(`https://${env.SHOPIFY_STORE_DOMAIN}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.SHOPIFY_CLIENT_ID, client_secret: env.SHOPIFY_CLIENT_SECRET }),
  });
  if (!res.ok) throw new Error(`Shopify token request failed (${res.status})`);
  const data = await res.json();
  cached = { token: data.access_token, expires: Date.now() + (data.expires_in || 86399) * 1000 };
  return cached.token;
}

export function resetTokenCache() { cached = null; }

export async function gql(env, query, variables, fetchFn = fetch) {
  const token = await getToken(env, fetchFn);
  const res = await fetchFn(`https://${env.SHOPIFY_STORE_DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Shopify API error (${res.status})`);
  const json = await res.json();
  if (json.errors) throw new Error('Shopify API error: ' + json.errors.map((e) => e.message).join('; '));
  return json.data;
}

function userErrors(payload, step) {
  if (payload?.userErrors?.length) throw new Error(`${step}: ` + payload.userErrors.map((e) => e.message).join('; '));
}

/** Upload the art to the store's Files. Returns { id, url } (url may be null while Shopify processes it). */
export async function uploadArt(env, { bytes, filename, mimeType }, fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
  const staged = await gql(env, `mutation($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) { stagedTargets { url resourceUrl parameters { name value } } userErrors { field message } }
  }`, { input: [{ resource: 'FILE', filename, mimeType, httpMethod: 'POST', fileSize: String(bytes.length) }] }, fetchFn);
  userErrors(staged.stagedUploadsCreate, 'Staged upload');
  const target = staged.stagedUploadsCreate.stagedTargets[0];

  const form = new FormData();
  for (const p of target.parameters) form.append(p.name, p.value);
  form.append('file', new Blob([bytes], { type: mimeType }), filename);
  const up = await fetchFn(target.url, { method: 'POST', body: form });
  if (!up.ok) throw new Error(`Art upload failed (${up.status})`);

  const created = await gql(env, `mutation($files: [FileCreateInput!]!) {
    fileCreate(files: $files) { files { id fileStatus } userErrors { field message } }
  }`, { files: [{ originalSource: target.resourceUrl, contentType: 'FILE', filename, alt: `Custom order art: ${filename}` }] }, fetchFn);
  userErrors(created.fileCreate, 'File create');
  const id = created.fileCreate.files[0].id;

  // Shopify processes the file for a moment before its link is ready.
  for (let i = 0; i < 6; i++) {
    const read = await gql(env, `query($id: ID!) { node(id: $id) { ... on GenericFile { url fileStatus } } }`, { id }, fetchFn);
    if (read.node?.url) return { id, url: read.node.url };
    if (read.node?.fileStatus === 'FAILED') throw new Error('Shopify could not process the art file');
    await sleep(1000);
  }
  return { id, url: null };
}

/** Create the draft order that you approve by pressing Send invoice. */
export async function createDraftOrder(env, { requestId, name, email, desc, quote, art }, fetchFn = fetch) {
  const specs = `${quote.shape} · ${quote.size} · ${quote.finish}`;
  const lineItems = [{
    title: `Custom stickers — ${specs} — ${quote.qty} pack`,
    quantity: 1,
    originalUnitPriceWithCurrency: { amount: quote.stickers.toFixed(2), currencyCode: 'USD' },
    requiresShipping: true,
    taxable: true,
    customAttributes: [
      { key: 'Request', value: requestId },
      { key: 'Material', value: 'Premium Cast Vinyl + Premium Laminate' },
      ...(art.url ? [{ key: 'Art file', value: art.url }] : []),
    ],
  }];
  if (quote.premask) {
    lineItems.push({
      title: `Pre-mask — ${quote.qty} decals @ $${quote.premaskEach.toFixed(2)}`,
      quantity: 1,
      originalUnitPriceWithCurrency: { amount: quote.premaskTotal.toFixed(2), currencyCode: 'USD' },
      requiresShipping: false,
      taxable: true,
    });
  }
  const note = [`Custom request ${requestId} from ${name}`, desc ? `Notes: ${desc}` : null, art.url ? `Art: ${art.url}` : `Art file ID: ${art.id}`].filter(Boolean).join('\n');

  const data = await gql(env, `mutation($input: DraftOrderInput!) {
    draftOrderCreate(input: $input) { draftOrder { id name legacyResourceId } userErrors { field message } }
  }`, { input: {
    email,
    note,
    tags: ['custom-request', 'needs-approval'],
    lineItems,
    customAttributes: [{ key: 'Customer name', value: name }, { key: 'Request', value: requestId }],
    presentmentCurrencyCode: 'USD',
    visibleToCustomer: false,
  } }, fetchFn);
  userErrors(data.draftOrderCreate, 'Draft order');
  const d = data.draftOrderCreate.draftOrder;
  const storeHandle = env.SHOPIFY_STORE_DOMAIN.replace('.myshopify.com', '');
  return { id: d.id, name: d.name, adminUrl: `https://admin.shopify.com/store/${storeHandle}/draft_orders/${d.legacyResourceId}` };
}
