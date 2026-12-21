// Helpers de DOM, toasts, fade e formatação pt-BR.
export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

export function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function formatMoney(v) {
  const n = Math.round(Number(v) || 0);
  // formatação manual pt-BR (independe do ICU do aparelho/navegador)
  const digits = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (n < 0 ? '-R$ ' : 'R$ ') + digits;
}

export function formatClock(minutes) {
  const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function toast(text, opts) {
  opts = opts || {};
  const box = $('#toasts');
  if (!box) return;
  const t = el('div', 'toast' + (opts.kind ? ' ' + opts.kind : ''),
    (opts.title ? '<small>' + escapeHtml(opts.title) + '</small>' : '') + escapeHtml(text));
  box.appendChild(t);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  const ms = opts.ms || 4200;
  setTimeout(() => {
    t.style.transition = 'opacity .35s, transform .35s';
    t.style.opacity = '0';
    t.style.transform = 'translateX(10px)';
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 380);
  }, ms);
}

export function fade(on, label, ms) {
  const f = $('#fade');
  const lab = $('#fadeLabel');
  if (!f) return Promise.resolve();
  if (label != null && lab) lab.textContent = label;
  if (on) {
    f.classList.add('on');
    return new Promise(r => setTimeout(r, ms == null ? 380 : ms));
  }
  f.classList.remove('on');
  return new Promise(r => setTimeout(r, ms == null ? 380 : ms));
}

export function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

export function show(sel, on) {
  const e = typeof sel === 'string' ? $(sel) : sel;
  if (e) e.classList.toggle('hidden', !on);
}

export function isShown(sel) {
  const e = typeof sel === 'string' ? $(sel) : sel;
  return !!e && !e.classList.contains('hidden');
}

export function formatSavedAt(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' +
      d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}
