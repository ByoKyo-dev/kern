// <kern-custom-order>: the KERN custom order form. Three steps, a live
// preview of the art cut to shape, and the order total. Submitting sends the
// request to the KERN custom-orders app, which emails it to the shop for
// approval. Nothing goes to the cart.

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'];
const ART_EXT = /\.(png|jpe?g|webp|svg|pdf|ai)$/i;
const MAX_BYTES = 20 * 1024 * 1024;
const SAMPLE_ART = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#E4FF3A" stroke="#0A0A0A" stroke-width="5"/><ellipse cx="36" cy="40" rx="5" ry="9" fill="#0A0A0A"/><ellipse cx="64" cy="40" rx="5" ry="9" fill="#0A0A0A"/><path d="M28 60 Q50 82 72 60" fill="none" stroke="#0A0A0A" stroke-width="6" stroke-linecap="round"/></svg>');
const ART_WIDTH = { '2 in': '46%', '3 in': '62%', '4 in': '78%' };
const BACK_WIDTH = { '2 in': '52%', '3 in': '68%', '4 in': '84%' };

class KernCustomOrder extends HTMLElement {
  connectedCallback() {
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.form = this.querySelector('form');
    this.config = JSON.parse(this.querySelector('[data-kern-config]').textContent);
    this.t = this.config.t;
    this.step = 1;
    this.file = null;
    this.fileUrl = '';
    const whole = (n) => Number.isInteger(n);
    this.money = (n) => new Intl.NumberFormat(this.config.locale || 'en-US', { style: 'currency', currency: this.config.currency || 'USD', minimumFractionDigits: whole(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);

    this.addEventListener('command', (e) => this.onCommand(e.command), { signal });
    this.form.addEventListener('change', (e) => this.onChange(e), { signal });
    this.form.addEventListener('input', () => this.setError(''), { signal });
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submit(); }, { signal });
    const drop = this.querySelector('[data-drop]');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.dataset.over = 'true'; }, { signal });
    drop.addEventListener('dragleave', () => { delete drop.dataset.over; }, { signal });
    drop.addEventListener('drop', (e) => { e.preventDefault(); delete drop.dataset.over; this.setFile(e.dataTransfer?.files?.[0]); }, { signal });
    this.render();
  }

  disconnectedCallback() {
    this.controller?.abort();
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl);
  }

  $(sel) { return this.querySelector(sel); }
  value(name) { return this.form.elements[name]?.value ?? ''; }

  onCommand(command) {
    if (command === '--next') {
      if (this.step === 1 && !this.file) return this.setError(this.t.err_file);
      this.goTo(this.step + 1);
    } else if (command === '--back') {
      this.goTo(this.step - 1);
    } else if (command === '--remove-file') {
      this.setFile(null);
    } else if (command === '--reset') {
      this.form.reset();
      this.setFile(null);
      this.$('[data-done]').hidden = true;
      this.$('[data-flow]').hidden = false;
      this.goTo(1);
    }
  }

  onChange(e) {
    if (e.target.name === 'art') {
      this.setFile(e.target.files?.[0]);
      e.target.value = '';
    }
    this.setError('');
    this.render();
  }

  goTo(step) {
    this.step = Math.min(3, Math.max(1, step));
    this.setError('');
    this.render();
    this.$('[data-flow]').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    this.$(`[data-panel="${this.step}"] h2`)?.focus({ preventScroll: true });
  }

  setFile(file) {
    if (this.fileUrl) URL.revokeObjectURL(this.fileUrl);
    this.fileUrl = '';
    this.file = null;
    if (file) {
      if (!ART_EXT.test(file.name)) { this.setError(this.t.err_type); this.render(); return; }
      if (file.size > MAX_BYTES) { this.setError(this.t.err_size); this.render(); return; }
      this.file = file;
      if (IMAGE_TYPES.includes(file.type)) this.fileUrl = URL.createObjectURL(file);
    }
    this.render();
  }

  quote() {
    const shape = this.value('shape');
    const size = this.value('size');
    const qty = Number(this.value('qty'));
    const stickers = this.config.prices[size]?.[qty] ?? 0;
    const premask = shape === 'Die-cut' && this.form.elements.premask.checked;
    const each = this.config.premask[size] || 0;
    const premaskTotal = premask ? Math.round(each * qty * 100) / 100 : 0;
    return { shape, size, qty, finish: this.value('finish'), stickers, premask, each, premaskTotal, total: Math.round((stickers + premaskTotal) * 100) / 100 };
  }

  render() {
    const q = this.quote();
    const set = (sel, text) => this.querySelectorAll(sel).forEach((el) => { el.textContent = text; });

    this.querySelectorAll('[data-step-pill]').forEach((el) => {
      const n = Number(el.dataset.stepPill);
      el.dataset.on = String(n <= this.step);
      if (n === this.step) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
    });
    this.querySelectorAll('[data-panel]').forEach((el) => { el.hidden = Number(el.dataset.panel) !== this.step; });

    // Step 01: the chosen file
    this.$('[data-file]').hidden = !this.file;
    if (this.file) {
      set('[data-file-name]', this.file.name);
      const kb = this.file.size > 1048576 ? (this.file.size / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(this.file.size / 1024)) + ' KB';
      set('[data-file-size]', kb);
      const thumb = this.$('[data-file-thumb]');
      thumb.hidden = !this.fileUrl;
      if (this.fileUrl) thumb.src = this.fileUrl;
      this.$('[data-file-badge]').hidden = !!this.fileUrl;
    }

    // Step 02: pre-mask only for die-cut
    this.$('[data-premask]').hidden = q.shape !== 'Die-cut';
    set('[data-premask-each]', this.t.premask_each.replace('__PRICE__', this.money(q.each)));

    // Live preview
    const art = this.fileUrl || SAMPLE_ART;
    this.querySelectorAll('[data-view]').forEach((el) => {
      el.hidden = el.dataset.view !== q.shape;
      el.querySelector('img').src = art;
      el.style.width = el.dataset.view === 'Kiss-cut' ? BACK_WIDTH[q.size] : ART_WIDTH[q.size];
    });
    this.$('[data-view="Circle"] img').style.objectFit = this.fileUrl ? 'cover' : 'contain';
    set('[data-preview-tag]', this.fileUrl ? `${q.shape} · ${q.size} · ${q.finish}` : this.t.sample);
    set('[data-preview-note]', this.fileUrl ? (q.shape === 'Circle' ? this.t.note_live : this.t.note_cut) : this.file ? this.t.note_no_preview : this.t.note_empty);
    this.$('[data-preview]').setAttribute('aria-label', this.t.preview_label.replace('__SHAPE__', q.shape));

    // Summary and review
    set('[data-sum-shape]', q.shape);
    set('[data-sum-size]', q.size);
    set('[data-sum-qty]', q.qty.toLocaleString(this.config.locale || 'en-US'));
    set('[data-sum-finish]', q.finish);
    this.$('[data-sum-premask-row]').hidden = !q.premask;
    set('[data-sum-premask]', this.money(q.premaskTotal));
    set('[data-total]', this.money(q.total));
    set('[data-review-art]', (this.file ? this.file.name : '—') + (this.value('desc').trim() ? '\n' + this.value('desc').trim() : ''));
    set('[data-review-sticker]', `${q.shape} · ${q.size} · ${q.finish}${q.premask ? ' · ' + this.t.premask : ''}\n${this.t.stickers.replace('__QTY__', q.qty.toLocaleString(this.config.locale || 'en-US'))}`);

    const agreed = this.form.elements.agree.checked;
    this.$('[data-agree-note]').hidden = agreed;
  }

  setError(message) {
    this.querySelectorAll('[data-error]').forEach((el) => {
      const inPanel = el.closest('[data-panel]');
      const show = message && (!inPanel || Number(inPanel.dataset.panel) === this.step);
      el.hidden = !show;
      el.textContent = show ? message : '';
    });
  }

  async submit() {
    if (this.sending) return;
    const name = this.value('name').trim();
    const email = this.value('email').trim();
    if (!this.file) return this.setError(this.t.err_file_missing);
    if (!name) return this.setError(this.t.err_name);
    if (!/^\S+@\S+\.\S+$/.test(email)) return this.setError(this.t.err_email);
    if (!this.form.elements.agree.checked) return this.setError(this.t.err_agree);
    if (!this.config.endpoint) return this.setError(this.t.err_closed);
    const token = this.form.elements['cf-turnstile-response']?.value;
    if (this.config.turnstile && !token) return this.setError(this.t.err_human);

    const q = this.quote();
    const data = new FormData();
    data.append('name', name);
    data.append('email', email);
    data.append('desc', this.value('desc').trim());
    data.append('shape', q.shape);
    data.append('size', q.size);
    data.append('qty', String(q.qty));
    data.append('finish', q.finish);
    data.append('premask', String(q.premask));
    data.append('agree', 'true');
    data.append('company', this.value('company'));
    if (token) data.append('cf-turnstile-response', token);
    data.append('art', this.file, this.file.name);

    const button = this.$('[data-submit]');
    const label = button.textContent;
    this.sending = true;
    button.disabled = true;
    button.textContent = this.t.sending;
    try {
      const res = await fetch(this.config.endpoint, { method: 'POST', body: data });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || !out.ok) throw new Error(out.error || this.t.err_network);
      set(this, '[data-done-tag]', this.t.done_tag.replace('__ID__', out.requestId));
      set(this, '[data-done-body]', this.t.done_body.replace('__EMAIL__', email).replace('__TOTAL__', this.money(q.total)));
      this.$('[data-flow]').hidden = true;
      const done = this.$('[data-done]');
      done.hidden = false;
      done.scrollIntoView({ block: 'start' });
      done.querySelector('h2')?.focus({ preventScroll: true });
    } catch (err) {
      this.setError(err.message || this.t.err_network);
      window.turnstile?.reset?.();
    } finally {
      this.sending = false;
      button.disabled = false;
      button.textContent = label;
    }
  }
}

function set(root, sel, text) { root.querySelectorAll(sel).forEach((el) => { el.textContent = text; }); }

if (!customElements.get('kern-custom-order')) customElements.define('kern-custom-order', KernCustomOrder);
