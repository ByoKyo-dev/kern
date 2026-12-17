# KERN — custom orders

The custom sticker order site for KERN (Indianapolis), served free by GitHub Pages:
**https://byokyo-dev.github.io/kern/**

Customers upload their art, pick shape, size, quantity, finish and pre-mask, see a live preview and the order total, then submit for approval. Nothing is charged here.

## Where requests go
Each request goes to **your Google Sheet** (through a small script you attach to it):
- a new row in the **Requests** tab — date, request number, status, name, email, sticker details, total, and a link to the art
- the art saved in a Google Drive folder called **KERN custom orders**
- an **email to you** with the details and the art attached (reply goes straight to the customer)

To approve: in Shopify admin, create a **draft order** for the total and press **Send invoice**, then set the row's Status to "Awaiting payment".
To decline: email the customer and set the Status to "Declined".

## One-time setup (about 10 minutes)
1. Create a new Google Sheet named **KERN custom orders**.
2. In the Sheet: **Extensions → Apps Script**. Delete what's there, paste everything from [`google-sheet/Code.gs`](google-sheet/Code.gs), and click **Save**.
3. In the function menu at the top choose **setup**, click **▶ Run**, and allow the permissions Google asks for (it says the app is unverified because you wrote it — click **Advanced → Go to … (unsafe)**; it's your own script). This creates the Requests tab and the Drive folder.
4. Click **Deploy → New deployment**, choose type **Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
5. Put that URL in `sheetUrl` in [`assets/config.js`](assets/config.js) (or send it to Claude to add).
6. Send yourself a test request from the live site.

If you change the script later: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy** (the URL stays the same).

## Changing things
- **Prices:** both `assets/config.js` (what's shown) and `google-sheet/Code.gs` (what you're told) — change them together
- **Your email, file size limit:** top of `google-sheet/Code.gs`
- **Words:** `index.html`, `thanks.html`, `agreement.html` (fill in the `[X]` placeholders)
- **Look:** `assets/kern.css`

Limits: art up to 10 MB; at most 30 requests an hour (stops spam floods). Google lets a free account send about 100 emails a day.
