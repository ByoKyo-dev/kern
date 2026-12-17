// KERN custom order form: three steps, a live preview of the art cut to
// shape, and the order total. Submitting emails the request (with the art
// attached) to the shop for approval. Nothing is charged here.
(() => {
  const cfg = window.KERN;
  const form = document.getElementById('order');
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const setText = (sel, text) => $$(sel).forEach((el) => { el.textContent = text; });

  const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
  const ART_EXT = /\.(png|jpe?g|webp|svg|pdf|ai)$/i;
  const ART_WIDTH = { '2 in': '46%', '3 in': '62%', '4 in': '78%' };
  const BACK_WIDTH = { '2 in': '52%', '3 in': '68%', '4 in': '84%' };
  const SAMPLE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#E4FF3A" stroke="#0A0A0A" stroke-width="5"/><ellipse cx="36" cy="40" rx="5" ry="9" fill="#0A0A0A"/><ellipse cx="64" cy="40" rx="5" ry="9" fill="#0A0A0A"/><path d="M28 60 Q50 82 72 60" fill="none" stroke="#0A0A0A" stroke-width="6" stroke-linecap="round"/></svg>');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

  const fileInput = form.elements.Art;
  let step = 1;
  let file = null;
  let fileUrl = '';

  // Shop links and footer year
  $$('[data-store-link]').forEach((a) => { a.href = cfg.storeUrl; });
  setText('[data-year]', String(new Date().getFullYear()));
  form.action = cfg.formEndpoint;

  function quote() {
    const shape = form.elements.Shape.value;
    const size = form.elements.Size.value;
    const qty = Number(form.elements.Quantity.value);
    const finish = form.elements.Finish.value;
    const stickers = cfg.prices[size][qty];
    const premask = shape === 'Die-cut' && $('#premask').checked;
    const each = cfg.premask[size];
    const premaskTotal = premask ? Math.round(each * qty * 100) / 100 : 0;
    return { shape, size, qty, finish, stickers, premask, each, premaskTotal, total: Math.round((stickers + premaskTotal) * 100) / 100 };
  }

  function setError(message) {
    $$('[data-error]').forEach((el) => {
      const show = message && Number(el.closest('[data-panel]').dataset.panel) === step;
      el.hidden = !show;
      el.textContent = show ? message : '';
    });
  }

  function render() {
    const q = quote();
    $$('[data-step-pill]').forEach((el) => {
      const n = Number(el.dataset.stepPill);
      el.dataset.on = String(n <= step);
      if (n === step) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    });
    $$('[data-panel]').forEach((el) => { el.hidden = Number(el.dataset.panel) !== step; });

    // Chosen file
    $('[data-file]').hidden = !file;
    if (file) {
      setText('[data-file-name]', file.name);
      setText('[data-file-size]', file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(file.size / 1024)) + ' KB');
      const thumb = $('[data-file-thumb]');
      thumb.hidden = !fileUrl;
      if (fileUrl) thumb.src = fileUrl;
      $('[data-file-badge]').hidden = !!fileUrl;
    }

    // Pre-mask is for die-cut only
    $('[data-premask]').hidden = q.shape !== 'Die-cut';
    setText('[data-premask-each]', '+' + money(q.each) + ' each');

    // Live preview
    $$('[data-view]').forEach((el) => {
      el.hidden = el.dataset.view !== q.shape;
      $('img', el).src = fileUrl || SAMPLE;
      el.style.width = el.dataset.view === 'Kiss-cut' ? BACK_WIDTH[q.size] : ART_WIDTH[q.size];
    });
    $('[data-view="Circle"] img').style.objectFit = fileUrl ? 'cover' : 'contain';
    $('[data-preview]').setAttribute('aria-label', `Live preview: ${q.shape} sticker`);
    setText('[data-preview-tag]', fileUrl ? `${q.shape} · ${q.size} · ${q.finish}` : 'Sample art');
    setText('[data-preview-note]', fileUrl
      ? (q.shape === 'Circle' ? 'Live preview.' : 'Live preview. The cut follows the edge of your art, so art with a solid background is cut around that background.')
      : file ? 'We can’t preview this file type here. We’ll check it before printing.' : `Upload art to see it as a ${q.shape.toLowerCase()} sticker.`);

    // Summary and review
    setText('[data-sum="Shape"]', q.shape);
    setText('[data-sum="Size"]', q.size);
    setText('[data-sum="Quantity"]', q.qty.toLocaleString('en-US'));
    setText('[data-sum="Finish"]', q.finish);
    $('[data-sum-premask-row]').hidden = !q.premask;
    setText('[data-sum-premask]', money(q.premaskTotal));
    setText('[data-total]', money(q.total));
    const notes = form.elements.Notes.value.trim();
    setText('[data-review-art]', (file ? file.name : '—') + (notes ? '\n' + notes : ''));
    setText('[data-review-sticker]', `${q.shape} · ${q.size} · ${q.finish}${q.premask ? ' · Pre-mask' : ''}\n${q.qty.toLocaleString('en-US')} stickers`);
    $('[data-agree-note]').hidden = form.elements.Agreement.checked;
  }

  function setFile(f) {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = '';
    file = null;
    if (!f) fileInput.value = '';
    if (f) {
      if (!ART_EXT.test(f.name)) { fileInput.value = ''; setError('Use a PNG, JPG, WebP, SVG, PDF or AI file.'); render(); return; }
      if (f.size > cfg.maxFileMB * 1048576) { fileInput.value = ''; setError(`Art files can be up to ${cfg.maxFileMB} MB.`); render(); return; }
      file = f;
      // Keep the file in the form so it's attached when the form is sent
      // (needed when it was dropped rather than picked).
      if (fileInput.files[0] !== f) { try { const dt = new DataTransfer(); dt.items.add(f); fileInput.files = dt.files; } catch { /* older browsers: pick the file instead of dropping it */ } }
      if (IMAGE_TYPES.includes(f.type)) fileUrl = URL.createObjectURL(f);
      setError('');
    }
    render();
  }

  function goTo(n) {
    step = Math.min(3, Math.max(1, n));
    setError('');
    render();
    document.getElementById('flow').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    $(`[data-panel="${step}"] h2`).focus({ preventScroll: true });
  }

  form.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (action === 'next') {
      if (step === 1 && !file) return setError('Upload your art to continue. A photo of a sketch is fine.');
      goTo(step + 1);
    } else if (action === 'back') {
      goTo(step - 1);
    } else if (action === 'remove') {
      setFile(null);
    }
  });

  form.addEventListener('change', (e) => {
    if (e.target === fileInput) { setFile(fileInput.files[0] || null); return; }
    setError('');
    render();
  });
  form.addEventListener('input', () => { setError(''); render(); });

  const drop = $('[data-drop]');
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.dataset.over = 'true'; });
  drop.addEventListener('dragleave', () => { delete drop.dataset.over; });
  drop.addEventListener('drop', (e) => { e.preventDefault(); delete drop.dataset.over; setFile(e.dataTransfer?.files?.[0] || null); });

  const ERR_NETWORK = 'We couldn’t send your request just now. Check your connection and try again in a minute.';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.elements.name.value.trim();
    const email = form.elements.email.value.trim();
    if (!file) return setError('Upload your art in step 01 first.');
    if (!name) return setError('Add your name so we know who the order is for.');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Add an email so we can send your order updates.');
    if (!form.elements.Agreement.checked) return setError('Please agree to the Custom order agreement.');
    if (!cfg.formId || !window.Forminit) return setError('Custom orders aren’t open yet. Check back soon.');

    const q = quote();
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const id = 'R-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => abc[b % abc.length]).join('');
    const data = new FormData();
    data.append('fi-sender-fullName', name);
    data.append('fi-sender-email', email);
    data.append('fi-text-request', id);
    data.append('fi-text-order-total', `${money(q.total)} + shipping & tax`);
    data.append('fi-text-shape', q.shape);
    data.append('fi-text-size', q.size);
    data.append('fi-text-quantity', String(q.qty));
    data.append('fi-text-finish', q.finish);
    data.append('fi-text-pre-mask', q.premask ? `Yes — ${money(q.premaskTotal)} (${money(q.each)} each)` : 'No');
    data.append('fi-text-notes', form.elements.Notes.value.trim() || '—');
    data.append('fi-text-agreement', 'Agreed to the Custom order agreement');
    data.append('fi-file-art', file, file.name);

    const button = $('[data-submit]');
    button.disabled = true;
    button.textContent = 'Sending…';
    try {
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 90000));
      const result = await Promise.race([new window.Forminit().submit(cfg.formId, data), timeout]);
      if (result?.error) throw new Error(result.error.message || 'error');
      try { sessionStorage.setItem('kern-request', JSON.stringify({ id, email, total: money(q.total) })); } catch { /* private mode */ }
      location.href = 'thanks.html';
    } catch (err) {
      console.error(err);
      setError(ERR_NETWORK);
      button.disabled = false;
      button.textContent = 'Submit for approval';
    }
  });

  render();
})();
