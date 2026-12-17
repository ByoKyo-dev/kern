# KERN — custom orders

The custom sticker order site for KERN (Indianapolis), served free by GitHub Pages:
**https://byokyo-dev.github.io/kern/**

Customers upload their art, pick shape, size, quantity, finish and pre-mask, see a live preview and the order total, then submit for approval. Each request is **emailed to you with the art attached**. Nothing is charged here.

## How a request reaches you
The form posts to [FormSubmit](https://formsubmit.co) (free), which emails the request to the address in `assets/config.js`. The email subject looks like `New custom request R-7K2QXM — Ana — $155`, and replying goes straight to the customer.

To approve: in Shopify admin, create a **draft order** for the total and press **Send invoice** — the customer gets a payment link.
To decline: reply to the email and tell them why.

## First-time setup
1. **Turn on GitHub Pages:** repo **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)` → Save.** After a minute the site is live at the address above.
2. **Activate the email:** send one test request from the live site. FormSubmit emails you an **Activate** link — click it. (Requests sent before you click arrive afterwards, but without their art, so send a fresh test.)
3. **Hide your email address (recommended):** FormSubmit's confirmation gives you a random code. In `assets/config.js`, change `formEndpoint` to `https://formsubmit.co/<that code>` so your email isn't visible in the page.
4. Check your spam folder the first time and mark the email "Not spam".

## Changing things
- **Prices, pre-mask, file size, shop link:** `assets/config.js`
- **Words:** `index.html`, `thanks.html`, `agreement.html` (fill in the `[X]` placeholders)
- **Look:** `assets/kern.css`

Limits: art files up to 10 MB (FormSubmit's limit). FormSubmit shows a quick "I'm not a robot" check after Submit to stop spam.
