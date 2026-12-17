# KERN — custom orders

The custom sticker order site for KERN (Indianapolis), served free by GitHub Pages:
**https://byokyo-dev.github.io/kern/**

Customers upload their art, pick shape, size, quantity, finish and pre-mask, see a live preview and the order total, then submit for approval. Each request is **emailed to you** with a link to download the art. Nothing is charged here.

## How a request reaches you
The form sends each request to [Forminit](https://forminit.com) (free: 250 requests a month, art up to 25 MB), which stores it with the art and emails you. Every request has a number like `R-7K2QXM`.

To approve: in Shopify admin, create a **draft order** for the total and press **Send invoice** — the customer gets a payment link.
To decline: email the customer and tell them why.

## First-time setup
1. **GitHub Pages** is already on (it deploys automatically from `main`).
2. **Forminit:** sign up free at forminit.com and create a form called "KERN custom orders".
   - Form settings → **Authentication: Public**.
   - Email notifications → send to your email.
   - Authorized domains (if offered) → add `byokyo-dev.github.io`.
   - Copy the **Form ID** (looks like `frm_…`) into `formId` in `assets/config.js`.
3. Send yourself a test request from the live site.

## Changing things
- **Prices, pre-mask, file size, shop link:** `assets/config.js`
- **Words:** `index.html`, `thanks.html`, `agreement.html` (fill in the `[X]` placeholders)
- **Look:** `assets/kern.css`

Limits: art up to 25 MB; one request every 5 seconds per visitor.
