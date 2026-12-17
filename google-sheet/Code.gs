/**
 * KERN custom orders — Google Sheet receiver.
 *
 * Paste this into the Sheet's Extensions → Apps Script, then Deploy → New
 * deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Each request from the custom order site:
 *   - saves the art to a Google Drive folder ("KERN custom orders")
 *   - adds a row to the "Requests" tab of this Sheet
 *   - emails you the request with the art attached
 */

const NOTIFY_EMAIL = 'ethanmccullough01@gmail.com';
const FOLDER_NAME = 'KERN custom orders';
const SHEET_NAME = 'Requests';
const MAX_FILE_MB = 10;
const MAX_PER_HOUR = 30; // stops anyone flooding the Sheet

// The script works out the price itself, so a changed price in the browser
// never reaches you.
const PRICES = {
  '2 in': { 20: 50, 50: 85, 100: 115, 250: 195, 500: 290, 1000: 450 },
  '3 in': { 20: 70, 50: 110, 100: 155, 250: 275, 500: 425, 1000: 680 },
  '4 in': { 20: 90, 50: 140, 100: 205, 250: 375, 500: 600, 1000: 980 },
};
const PREMASK_EACH = { '2 in': 0.10, '3 in': 0.15, '4 in': 0.25 };
const SHAPES = ['Die-cut', 'Kiss-cut', 'Circle'];
const FINISHES = ['Gloss', 'Matte'];
const FILE_TYPES = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg',
  'application/pdf': 'pdf', 'application/postscript': 'ai', 'application/illustrator': 'ai',
};
const HEADERS = ['Received', 'Request', 'Status', 'Name', 'Email', 'Shape', 'Size', 'Quantity', 'Finish', 'Pre-mask', 'Order total', 'Notes', 'Art file'];

function doPost(e) {
  try {
    return reply(handle(JSON.parse(e.postData.contents)));
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'We couldn’t send your request just now. Try again in a minute.' });
  }
}

// Opening the web app address in a browser shows this.
function doGet() {
  return ContentService.createTextOutput('KERN custom orders is running.');
}

function handle(d) {
  // Bots fill in the hidden "company" field; pretend it worked.
  if (d.company) return { ok: true, requestId: newId() };

  const cache = CacheService.getScriptCache();
  const count = Number(cache.get('hourly') || 0);
  if (count >= MAX_PER_HOUR) return { ok: false, error: 'We’re getting a lot of requests right now. Try again later.' };
  cache.put('hourly', String(count + 1), 3600);

  const name = clean(d.name, 100);
  const email = clean(d.email, 254).toLowerCase();
  const notes = clean(d.notes, 1000);
  if (!name) return { ok: false, error: 'Add your name so we know who the order is for.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Add an email so we can send your order updates.' };
  if (d.agree !== true) return { ok: false, error: 'Please agree to the Custom order agreement.' };

  const size = String(d.size);
  const qty = Number(d.qty);
  if (!SHAPES.includes(d.shape) || !PRICES[size] || !PRICES[size][qty] || !FINISHES.includes(d.finish)) {
    return { ok: false, error: 'Pick a shape, size, quantity and finish.' };
  }
  const premask = d.premask === true && d.shape === 'Die-cut';
  const premaskTotal = premask ? Math.round(PREMASK_EACH[size] * qty * 100) / 100 : 0;
  const total = PRICES[size][qty] + premaskTotal;

  const art = d.art || {};
  const ext = FILE_TYPES[art.type] || (/\.ai$/i.test(art.name || '') ? 'ai' : null);
  if (!ext || !art.data) return { ok: false, error: 'Upload a PNG, JPG, WebP, SVG, PDF or AI file.' };
  const bytes = Utilities.base64Decode(art.data);
  if (bytes.length > MAX_FILE_MB * 1024 * 1024) return { ok: false, error: `Art files can be up to ${MAX_FILE_MB} MB.` };

  const id = newId();
  const baseName = String(art.name || 'art').replace(/\.[^.]*$/, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'art';
  const blob = Utilities.newBlob(bytes, art.type || 'application/octet-stream', `KERN-${id}-${baseName}.${ext}`);
  const file = folder().createFile(blob);

  const money = (n) => '$' + n.toFixed(2).replace(/\.00$/, '');
  const premaskText = premask ? `Yes — ${money(premaskTotal)} (${money(PREMASK_EACH[size])} each)` : 'No';
  const totalText = `${money(total)} + shipping & tax`;

  sheet().appendRow([new Date(), id, 'Needs approval', name, email, d.shape, size, qty, d.finish, premaskText, totalText, notes || '—', file.getUrl()]);

  const lines = [
    ['Request', id], ['Name', name], ['Email', email], ['Sticker', `${d.shape} · ${size} · ${d.finish}`],
    ['Quantity', qty], ['Pre-mask', premaskText], ['Order total', totalText], ['Notes', notes || '—'], ['Art', file.getUrl()],
  ];
  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    replyTo: email,
    subject: `New custom request ${id} — ${name} — ${money(total)}`,
    body: lines.map(([k, v]) => `${k}: ${v}`).join('\n') + '\n\nTo approve: in Shopify admin, create a draft order for the total and press Send invoice.',
    htmlBody: emailHtml(lines, id),
    attachments: bytes.length <= 20 * 1024 * 1024 ? [blob] : [],
  });

  return { ok: true, requestId: id };
}

function emailHtml(lines, id) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = lines.map(([k, v]) => `<tr><td style="padding:8px 16px 8px 0;border-top:1px solid #333;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;border-top:1px solid #333;font-weight:700">${k === 'Art' ? `<a style="color:#E4FF3A" href="${esc(v)}">Open in Google Drive</a>` : esc(v)}</td></tr>`).join('');
  return `<div style="font-family:Arial,sans-serif;background:#0A0A0A;color:#E4FF3A;padding:28px"><div style="font-size:26px;font-weight:900;text-transform:uppercase">New custom request</div><div style="margin:4px 0 20px">${esc(id)} · the art is attached</div><table style="border-collapse:collapse;color:#E4FF3A;font-size:15px">${rows}</table><p style="font-size:13px;margin-top:20px">To approve: in Shopify admin, create a draft order for the total and press <b>Send invoice</b>. Then set this request's Status in the Sheet.</p></div>`;
}

function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#0A0A0A').setFontColor('#E4FF3A');
    const statuses = SpreadsheetApp.newDataValidation().requireValueInList(['Needs approval', 'Awaiting payment', 'Paid', 'Printing', 'Shipped', 'Declined'], true).build();
    sh.getRange('C2:C').setDataValidation(statuses);
  }
  return sh;
}

function folder() {
  const found = DriveApp.getFoldersByName(FOLDER_NAME);
  return found.hasNext() ? found.next() : DriveApp.createFolder(FOLDER_NAME);
}

function newId() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = 'R-';
  for (let i = 0; i < 6; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor (▶ Run) to approve permissions and create the Requests tab. */
function setup() {
  sheet();
  folder();
}
