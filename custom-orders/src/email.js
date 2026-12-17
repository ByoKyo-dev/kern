// Emails you each new custom request, through Resend (resend.com).
import { money } from './pricing.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function buildEmail({ requestId, name, email, desc, quote, art, draft, originalName }) {
  const rows = [
    ['Customer', `${name} (${email})`],
    ['Sticker', `${quote.shape} · ${quote.size} · ${quote.finish}${quote.premask ? ' · Pre-mask' : ''}`],
    ['Quantity', String(quote.qty)],
    ['Stickers', money(quote.stickers)],
    ...(quote.premask ? [['Pre-mask', money(quote.premaskTotal)]] : []),
    ['Order total', `${money(quote.total)} + shipping & tax`],
    ['Art file', originalName],
    ...(desc ? [['Notes', desc]] : []),
  ];
  const subject = `New custom request ${requestId} — ${name} — ${money(quote.total)}`;
  const text = [
    `New KERN custom request ${requestId}`, '',
    ...rows.map(([k, v]) => `${k}: ${v}`), '',
    art.url ? `Download art: ${art.url}` : 'Art is in Shopify admin > Content > Files.',
    `Review the draft order: ${draft.adminUrl}`, '',
    'To approve: open the draft order and press Send invoice. The customer gets a payment link.',
    'To decline: email the customer, then delete the draft order.',
  ].join('\n');
  const html = `<div style="font-family:Inter,Arial,sans-serif;background:#0A0A0A;color:#E4FF3A;padding:32px">
  <div style="font-size:28px;font-weight:900;text-transform:uppercase;margin:0 0 4px">New custom request</div>
  <div style="font-size:14px;margin:0 0 24px">${esc(requestId)} · draft ${esc(draft.name)}</div>
  <table style="border-collapse:collapse;width:100%;max-width:560px;font-size:15px">${rows.map(([k, v]) => `<tr><td style="padding:10px 0;border-top:1px solid #333;width:130px;vertical-align:top">${esc(k)}</td><td style="padding:10px 0;border-top:1px solid #333;font-weight:700;white-space:pre-wrap">${esc(v)}</td></tr>`).join('')}</table>
  <div style="margin:28px 0 0">
    <a href="${esc(draft.adminUrl)}" style="display:inline-block;background:#E4FF3A;color:#0A0A0A;padding:14px 22px;border-radius:999px;font-weight:900;text-decoration:none;text-transform:uppercase">Review &amp; approve</a>
    ${art.url ? `<a href="${esc(art.url)}" style="display:inline-block;margin-left:10px;border:2px solid #E4FF3A;color:#E4FF3A;padding:12px 20px;border-radius:999px;font-weight:900;text-decoration:none;text-transform:uppercase">Download art</a>` : ''}
  </div>
  <p style="font-size:13px;line-height:1.5;margin:24px 0 0">To approve, open the draft order and press <b>Send invoice</b>. The customer gets a payment link. To decline, email the customer, then delete the draft order.</p>
</div>`;
  return { subject, text, html };
}

export async function sendEmail(env, message, fetchFn = fetch) {
  const res = await fetchFn('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM || 'KERN Orders <onboarding@resend.dev>', to: [env.NOTIFY_EMAIL], reply_to: message.replyTo, subject: message.subject, text: message.text, html: message.html }),
  });
  if (!res.ok) throw new Error(`Email failed (${res.status}): ${await res.text()}`);
}
