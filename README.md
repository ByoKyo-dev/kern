# KERN

Code for the KERN sticker shop (Indianapolis).

- `custom-orders/` — the custom order app. It receives requests from the Custom page, saves the art in Shopify, creates a draft order waiting for approval, and emails you.
- `theme/` — copies of the KERN theme files for the Custom page (the live copies are in the Shopify theme).

## How a custom order works

1. A customer fills in the Custom page (`/pages/custom`): art, shape, size, quantity, finish, pre-mask, name, email, agreement.
2. The app checks it's a person (Cloudflare Turnstile, 3 requests a minute per address, a hidden bot trap), checks the file really is an image or PDF, and **recalculates the price itself**, so a changed price in the browser can't get through.
3. The art goes into **Shopify admin → Content → Files**, named `KERN-R-XXXXXX-...`.
4. A **draft order** is created, tagged `custom-request` and `needs-approval`. Nothing is charged.
5. You get an **email** with the details, a Download art button and a Review & approve button.
6. **To approve:** open the draft order and press **Send invoice**. The customer gets a payment link. When they pay, it becomes a normal order.
   **To decline:** email the customer, then delete the draft order.

## One-time setup (about 20 minutes)

You need free accounts at Cloudflare and Resend. Never paste keys into chats, emails or this repo.

### 1. Shopify app (gives the app permission to your store)
1. Go to the Shopify **Dev Dashboard** (dev.shopify.com) with the account that owns KERN, and create an app named `KERN custom orders`.
2. In the app's version settings, choose these access scopes: `write_draft_orders`, `read_draft_orders`, `write_files`, `read_files`. Release the version.
3. Install the app on the KERN store.
4. Copy the app's **Client ID** and **Client secret** (Settings). You'll add them in step 4.

### 2. Resend (sends the email)
1. Sign up at resend.com with `ethanmccullough01@gmail.com`.
2. Create an **API key**.
3. Until you add your own domain in Resend, emails come from `onboarding@resend.dev` and can only go to your own address — that's fine for this. Later, verify a domain and set `EMAIL_FROM` (e.g. `KERN Orders <orders@yourdomain.com>`).

### 3. Cloudflare Turnstile (stops bots)
1. In the Cloudflare dashboard, open **Turnstile** and add a widget for your store's domain (`i4cx-hzg9vi-y3.myshopify.com`, plus your own domain if you add one).
2. Copy the **Site key** (public) and **Secret key** (private).

### 4. Deploy the app on Cloudflare Workers
1. In Cloudflare: **Workers & Pages → Create → Import a repository**, pick this repo, and set the root directory to `custom-orders`.
2. In the Worker's **Settings → Variables and secrets**, add these as **Secrets**:
   - `SHOPIFY_CLIENT_ID`
   - `SHOPIFY_CLIENT_SECRET`
   - `TURNSTILE_SECRET_KEY`
   - `RESEND_API_KEY`
3. Deploy. Your app's address looks like `https://kern-custom-orders.<you>.workers.dev`. Open `/health` on it — it should say `ok`.

The plain settings (store domain, your email, allowed sites) are in `custom-orders/wrangler.jsonc`. If you add your own domain to the store, add it to `ALLOWED_ORIGINS`, separated by a comma.

### 5. Connect the store
In Shopify admin → Online Store → Themes → Customize → **Theme settings → Custom orders**:
- **Custom order app address:** `https://kern-custom-orders.<you>.workers.dev/custom-request`
- **Turnstile site key:** the site key from step 3
- **Custom order agreement link:** your agreement page (optional; defaults to your Terms of Service)

Send yourself a test request. You should get the email within a minute and see the draft order in Shopify.

## Prices

The price table and pre-mask prices live in `custom-orders/src/pricing.js` (what's charged) and in the `data-kern-config` block of `theme/templates/page.custom.liquid` (what's shown). Change both together.

## Developing

```
cd custom-orders
npm install
npm test          # runs the checks
cp .dev.vars.example .dev.vars   # add test keys, never commit this file
npm run dev
```
