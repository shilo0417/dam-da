// 화면 부품: 페이지 쌓기(뒤로가기 지원), 아래에서 올라오는 시트, 확인창, 토스트
import { h } from '../util.js';

// ---------- 페이지 (안드로이드 뒤로가기 버튼과 연결) ----------
const stack = [];
let ignorePop = 0;
window.addEventListener('popstate', () => {
  if (ignorePop > 0) { ignorePop--; return; }
  const top = stack[stack.length - 1];
  if (top) top.close(true);
});

export function pushLayer(el, { onClose, kind = 'page' } = {}) {
  const layer = { el, kind, closed: false };
  layer.close = (fromPop = false) => {
    if (layer.closed) return; layer.closed = true;
    const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1);
    if (!fromPop) { ignorePop++; history.back(); }
    el.classList.add('leaving');
    const done = () => { el.remove(); onClose && onClose(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 240);
  };
  stack.push(layer);
  history.pushState({ layer: stack.length }, '');
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('shown'));
  return layer;
}
export function closeAllLayers() { while (stack.length) stack[stack.length - 1].close(); }
export function topLayer() { return stack[stack.length - 1]; }

export function page(title, body, { actions = [], onClose, cls = '' } = {}) {
  const el = h('section', { class: 'page ' + cls, role: 'dialog', 'aria-label': title });
  const layer = pushLayer(el, { onClose });
  el.append(
    h('header', { class: 'page-head' },
      h('button', { class: 'icon-btn', 'aria-label': '뒤로', onclick: () => layer.close() }, icon('back')),
      h('h1', {}, title),
      h('div', { class: 'page-actions' }, actions)),
    h('div', { class: 'page-body' }, body));
  return layer;
}

export function sheet(content, { onClose, cls = '', title } = {}) {
  const el = h('div', { class: 'sheet-wrap ' + cls });
  const panel = h('div', { class: 'sheet', role: 'dialog' }, h('div', { class: 'sheet-grip' }), title ? h('h2', { class: 'sheet-title' }, title) : null, content);
  const back = h('div', { class: 'sheet-back' });
  el.append(back, panel);
  const layer = pushLayer(el, { onClose, kind: 'sheet' });
  back.addEventListener('click', () => layer.close());
  // 아래로 끌어서 닫기
  let sy = null;
  panel.querySelector('.sheet-grip').addEventListener('pointerdown', e => { sy = e.clientY; panel.setPointerCapture(e.pointerId); });
  panel.addEventListener('pointermove', e => { if (sy == null) return; const d = Math.max(0, e.clientY - sy); panel.style.transform = `translateY(${d}px)`; });
  panel.addEventListener('pointerup', e => { if (sy == null) return; const d = e.clientY - sy; sy = null; panel.style.transform = ''; if (d > 90) layer.close(); });
  return layer;
}

export function confirmBox(message, { ok = '확인', cancel = '취소', danger = false, title } = {}) {
  return new Promise(res => {
    const el = h('div', { class: 'dialog-wrap' });
    let layer;
    const finish = v => { res(v); layer.close(); };
    el.append(h('div', { class: 'dialog-back', onclick: () => finish(false) }),
      h('div', { class: 'dialog', role: 'alertdialog' },
        title ? h('h2', {}, title) : null,
        h('p', {}, message),
        h('div', { class: 'dialog-btns' },
          cancel ? h('button', { class: 'btn ghost', onclick: () => finish(false) }, cancel) : null,
          h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => finish(true) }, ok))));
    layer = pushLayer(el, { kind: 'dialog', onClose: () => res(false) });
  });
}

let toastEl = null, toastTimer = null;
export function toast(msg, ms = 2200) {
  if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status' }); document.body.append(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
}

// ---------- 손그림 느낌 아이콘 (SVG) ----------
const ICONS = {
  back: '<path d="M15 5 L8 12 L15 19"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  list: '<path d="M8 7h12M8 12h12M8 17h12"/><circle cx="4.5" cy="7" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17" r="1"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  pencil: '<path d="M5 19l1-4L16 5l3 3L9 18z"/><path d="M14 7l3 3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  people: '<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="10" r="2.4"/><path d="M3.5 19c.6-3.2 3-5 5.5-5s4.9 1.8 5.5 5M14 15.2c2.6-.6 5.4.6 6.3 3.8"/>',
  undo: '<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 010 10h-2"/>',
  redo: '<path d="M15 7l4.5 4.5L15 16"/><path d="M19 11.5h-9a5 5 0 000 10h2"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2.5"/><path d="M5 15V6a1.5 1.5 0 011.5-1.5H15"/>',
  paste: '<rect x="5" y="5" width="14" height="15" rx="2.5"/><path d="M9 4h6v3H9z"/>',
  cut: '<circle cx="6.5" cy="17" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/><path d="M8.5 15.5L18 4M15.5 15.5L6 4"/>',
  dup: '<rect x="4" y="4" width="10" height="10" rx="2"/><rect x="10" y="10" width="10" height="10" rx="2"/><path d="M15 13v4M13 15h4"/>',
  trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4.5 4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 01-8 0z"/><path d="M8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M8.5 20h7"/>',
  chat: '<path d="M5 6.5h14a1.5 1.5 0 011.5 1.5v8A1.5 1.5 0 0119 17.5H10l-4 3v-3H5A1.5 1.5 0 013.5 16V8A1.5 1.5 0 015 6.5z"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v6.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V12"/>',
  shelf: '<path d="M3.5 19.5h17"/><rect x="5" y="9" width="5" height="10" rx="1.6"/><rect x="13" y="6" width="5.5" height="13" rx="1.8"/>',
  sound: '<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9.5a4 4 0 010 5M17.8 7a7.5 7.5 0 010 10"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.4"/>',
  invite: '<circle cx="10" cy="9" r="3.2"/><path d="M4 19c.7-3.4 3.2-5.2 6-5.2s5.3 1.8 6 5.2M18 7v6M15 10h6"/>',
  year: '<path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-6h6v6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/>',
};
export function icon(name, cls = '') {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ico ' + cls); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name] || '';
  return s;
}

// 토글 스위치
export function toggle(checked, onchange, label) {
  const inp = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label || '' });
  inp.checked = !!checked;
  inp.addEventListener('change', () => onchange(inp.checked));
  return h('label', { class: 'switch' }, inp, h('span', { class: 'switch-track' }, h('span', { class: 'switch-knob' })));
}

// 단계 선택 (약함/보통/강함 + 사용자 지정)
export function segmented(options, value, onchange) {
  const wrap = h('div', { class: 'seg', role: 'radiogroup' });
  const render = v => {
    wrap.innerHTML = '';
    for (const [k, label] of options) {
      wrap.append(h('button', { class: 'seg-btn' + (k === v ? ' on' : ''), role: 'radio', 'aria-checked': String(k === v), onclick: () => { render(k); onchange(k); } }, label));
    }
  };
  render(value);
  return wrap;
}
