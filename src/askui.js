// Escapable DOM text prompt (works with Android soft keyboard, backdrop click-to-close, 44px+ close button, Escape key).
// Values are read as plain strings; nothing is ever inserted as HTML.
import { resetInputLocks, IN } from './input.js';

let backdrop = null;
let cancelCb = null;

export function askText(label, initial, cb, { secret = false, multiline = false, max = 400 } = {}) {
  closeAsk();
  IN.modalBlocked = true;

  backdrop = document.createElement('div');
  backdrop.id = 'woz-ask-backdrop';
  backdrop.style.cssText =
    'position:fixed;inset:0;z-index:85;background:rgba(4,4,6,0.72);backdrop-filter:blur(4px);' +
    'display:flex;align-items:center;justify-content:center;padding:max(14px,env(safe-area-inset-top)) max(14px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(14px,env(safe-area-inset-left));box-sizing:border-box;';

  const card = document.createElement('div');
  card.style.cssText =
    'width:min(680px,94vw);max-height:86dvh;overflow:auto;background:#0a0806;border:2px solid #f5b82e;' +
    'border-radius:12px;padding:16px;font:14px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace;color:#ece4d2;' +
    'box-shadow:0 20px 50px rgba(0,0,0,0.75);box-sizing:border-box;';

  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:10px;';

  const l = document.createElement('div');
  l.textContent = label;
  l.style.cssText = 'color:#f5b82e;white-space:pre-wrap;font-weight:600;flex:1;padding-top:8px;';

  const done = (v) => {
    const fn = cb;
    cancelCb = null;
    closeAsk();
    if (fn) fn(v);
  };
  cancelCb = () => done(null);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', 'Close dialog');
  closeBtn.style.cssText =
    'min-width:44px;min-height:44px;border-radius:10px;background:#1a1308;color:#f5b82e;border:1.5px solid #f5b82e;' +
    'font:700 22px/1 sans-serif;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center;';
  closeBtn.onclick = () => done(null);
  head.append(l, closeBtn);

  const inp = document.createElement(multiline ? 'textarea' : 'input');
  if (!multiline) inp.type = secret ? 'password' : 'text';
  else inp.rows = 8;
  inp.value = initial || '';
  inp.maxLength = max;
  inp.autocomplete = 'off';
  inp.spellcheck = false;
  inp.style.cssText =
    'width:100%;box-sizing:border-box;background:#060504;color:#f5b82e;border:1.5px solid #8a6514;' +
    'border-radius:8px;font:15px ui-monospace,monospace;padding:10px 12px;outline:none;';

  const row = document.createElement('div');
  row.style.cssText = 'margin-top:12px;display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;';

  const mk = (t, f, primary) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.style.cssText =
      `min-width:88px;min-height:44px;border-radius:10px;padding:0 18px;font:700 13px ui-monospace,monospace;cursor:pointer;` +
      (primary
        ? 'background:#f5b82e;color:#060504;border:1.5px solid #f5b82e;'
        : 'background:#14100a;color:#ece4d2;border:1.5px solid #8a6514;');
    b.onclick = f;
    row.appendChild(b);
  };
  mk('Cancel', () => done(null), false);
  mk('Confirm', () => done(inp.value), true);

  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && (!multiline || e.ctrlKey)) {
      e.preventDefault();
      done(inp.value);
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      done(null);
    }
  });

  backdrop.addEventListener('pointerdown', (e) => {
    if (e.target === backdrop) {
      e.preventDefault();
      e.stopPropagation();
      done(null);
    }
  });

  card.append(head, inp, row);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  setTimeout(() => inp.focus(), 0);
  return inp;
}

export function closeAsk() {
  if (backdrop) {
    backdrop.remove();
    backdrop = null;
    IN.modalBlocked = false;
    resetInputLocks();
  }
  cancelCb = null;
}

export function cancelAsk() {
  if (cancelCb) {
    const fn = cancelCb;
    cancelCb = null;
    fn();
    return true;
  }
  if (backdrop) {
    closeAsk();
    return true;
  }
  return false;
}

export const asking = () => !!backdrop;
