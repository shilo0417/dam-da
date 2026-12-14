// 화면 부품: 페이지 쌓기(뒤로가기 지원), 아래에서 올라오는 시트, 확인창, 토스트
import { h, ymd, parseYmd, prettyDate, DOW } from '../util.js';

// ---------- 페이지 (안드로이드 뒤로가기 버튼과 연결) ----------
const stack = [];
let ignorePop = 0;
// 크롬은 사람이 화면을 만지기 전에 쌓은 기록을 뒤로가기 때 건너뜀. 그래서 첫 터치 전에 연 화면은
// 기록을 미뤄 두었다가 처음 만질 때 순서대로 쌓음 (그래야 뒤로가기가 그 화면을 닫음)
let touched = false;
function pushEntry(layer) {
  layer.pushed = touched;
  if (touched) history.pushState({ layer: stack.length }, '');
}
// 실수로 뒤로가기를 했을 때 바로 나가지 않게: 맨 아래에 '나가기 확인' 칸을 깔아 둠 (안드로이드 등, 아이폰/아이패드 제외)
let exitOn = false, exitG = null, exitAt = 0;
export function enableExitGuard() { exitOn = true; }
function armExit() {
  if (!exitOn || exitG || Date.now() - exitAt < 2000) return;
  const layer = { el: null, kind: 'guard', closed: false, exit: true, pushed: true };
  layer.close = (fromPop = false) => {
    if (layer.closed) return; layer.closed = true;
    const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1);
    exitG = null;
    if (fromPop) { exitAt = Date.now(); toast('한 번 더 뒤로 가면 dam·da를 닫아요', 2000); }
    else { ignorePop++; history.back(); }
  };
  exitG = layer;
  stack.unshift(layer);
  history.pushState({ exit: 1 }, '');
}
function onTouch() {
  if (!touched) touched = true;
  // 맨 아래 칸부터, 그다음 미뤄 둔 화면들
  armExit(); // 기록은 개수로만 짝지어지므로(뒤로가기 한 번 = 맨 위 하나 닫기) 언제 깔아도 됨
  stack.forEach(l => { if (!l.pushed) { l.pushed = true; history.pushState({ layer: 1 }, ''); } });
}
['pointerup', 'touchend', 'keydown', 'click'].forEach(t => addEventListener(t, onTouch, true));
// Esc(패드/PC 키보드): 맨 위 화면 하나 닫기 = 뒤로가기와 같음. 처음 안내 중이거나 홈 화면이면 아무것도 안 함
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || document.documentElement.classList.contains('tut-on')) return;
  const top = stack[stack.length - 1];
  if (!top || top.exit) return;
  e.preventDefault();
  if (top.pushed) history.back(); else top.close(true);
});
window.addEventListener('popstate', () => {
  if (ignorePop > 0) { ignorePop--; return; }
  const top = stack[stack.length - 1];
  if (top) top.close(true);
});
// 실험판 안드로이드 앱(DamdaLab): 앱의 뒤로가기가 웹뷰 기록에 맡기지 않고 여기를 직접 부름.
// 웹뷰는 기록 일부를 건너뛰어서 편집 취소, '한 번 더 뒤로 가면 닫아요' 안내가 빠지고 바로 꺼졌음.
// true = 앱 안에서 처리함, false = 앱을 닫아도 됨
window.__damdaBack = () => {
  const top = stack[stack.length - 1];
  if (top) { if (top.pushed) history.back(); else top.close(true); return true; }
  if (exitOn && Date.now() - exitAt > 2000) { exitAt = Date.now(); toast('한 번 더 뒤로 가면 dam·da를 닫아요', 2000); return true; }
  return false;
};

export function pushLayer(el, { onClose, kind = 'page' } = {}) {
  const layer = { el, kind, closed: false };
  layer.close = (fromPop = false) => {
    if (layer.closed) return;
    // 이 화면 안에서 걸어 둔 뒤로가기 연결이 위에 남아 있으면 먼저 거둠
    if (!fromPop) while (stack.length && stack[stack.length - 1] !== layer && stack[stack.length - 1].kind === 'guard' && !stack[stack.length - 1].exit) stack[stack.length - 1].close();
    layer.closed = true;
    const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1);
    document.documentElement.classList.toggle('layered', stack.some(l => l.kind === 'page'));
    if (!fromPop && layer.pushed) { ignorePop++; history.back(); }
    el.classList.add('leaving');
    const done = () => { el.remove(); onClose && onClose(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 240);
  };
  pushEntry(layer);
  stack.push(layer);
  document.documentElement.classList.toggle('layered', stack.some(l => l.kind === 'page'));
  document.body.append(el);
  requestAnimationFrame(() => el.classList.add('shown'));
  return layer;
}
// 화면 안의 '뒤로' 버튼(방↔병, 편집 취소, 확대 카드 닫기 등)도 안드로이드 뒤로가기와 연결.
// onBack: 뒤로가기를 했을 때 할 일. 버튼으로 먼저 끝냈으면 release()로 기록을 거둬 감.
export function backGuard(onBack) {
  const layer = { el: null, kind: 'guard', closed: false };
  layer.close = (fromPop = false) => {
    if (layer.closed) return; layer.closed = true;
    const i = stack.indexOf(layer); if (i >= 0) stack.splice(i, 1);
    if (fromPop) onBack();
    else if (layer.pushed) { ignorePop++; history.back(); }
  };
  pushEntry(layer);
  stack.push(layer);
  return { release: () => layer.close(false), get active() { return !layer.closed; } };
}
// 위에 쌓인 화면만 닫음 (홈 화면에 걸린 뒤로가기 연결은 그대로)
export function closeAllLayers() {
  const first = stack.findIndex(l => l.kind !== 'guard'); if (first < 0) return;
  while (stack.length > first) stack[stack.length - 1].close();
}
export function topLayer() { return stack[stack.length - 1]; }

export function page(title, body, { actions = [], onClose, cls = '' } = {}) {
  const el = h('section', { class: 'page ' + cls, role: 'dialog', 'aria-label': title });
  const layer = pushLayer(el, { onClose });
  el.append(
    h('header', { class: 'page-head' },
      h('button', { class: 'icon-btn', 'aria-label': '뒤로', onclick: () => (el.__onBack ? el.__onBack() : layer.close()) }, icon('back')),
      h('h1', {}, title),
      h('div', { class: 'page-actions' }, actions)),
    h('div', { class: 'page-body' }, body));
  // 목록이 한 줄씩 떠오르도록 순서 번호 (CSS rise-in)
  el.querySelectorAll('.set-item, .set-sec, .rec-item, .notice-card, .ach-item').forEach((n, i) => n.style.setProperty('--i', i));
  // 떠오르기는 처음 열 때만 (값이 바뀌어 다시 그릴 때마다 목록 전체가 다시 떠오르지 않게)
  setTimeout(() => el.classList.add('entered'), 1000);
  return layer;
}

export function sheet(content, { onClose, cls = '', title } = {}) {
  const el = h('div', { class: 'sheet-wrap ' + cls });
  const panel = h('div', { class: 'sheet', role: 'dialog' }, h('div', { class: 'sheet-grip' }), title ? h('h2', { class: 'sheet-title' }, title) : null, content);
  const back = h('div', { class: 'sheet-back' });
  el.append(back, panel);
  const layer = pushLayer(el, { onClose, kind: 'sheet' });
  back.addEventListener('click', () => layer.close());
  // 닫기 버튼 (끌어내리기, 바깥 누르기를 모르는 사람도 닫을 수 있게). 처음 안내 중에는 숨김
  panel.prepend(h('button', { class: 'sheet-x', 'aria-label': '닫기', onclick: () => layer.close() }, icon('x')));
  // 아래로 끌기: 손잡이·제목을 잡고 끌거나, 내용을 맨 위까지 올린 상태에서 더 끌어내리면 카드가 손가락을 따라 내려옴.
  // 충분히 내리고 놓으면 닫히고, 덜 내리면 제자리로 통 돌아옴. 처음 안내 중에는 닫히지 않고 늘 제자리로
  // (예전엔 안내 중일 때만 화면 전체가 같이 밀려 내려가 다시 올릴 수 없었고, 평소엔 반대로 안 내려가던 차이를 하나로)
  const tutOn = () => document.documentElement.classList.contains('tut-on');
  const follow = d => { panel.style.transform = `translateY(${d > 0 ? d : d * 0.12}px)`; };
  const release = d => {
    panel.classList.remove('dragging');
    if (d > Math.min(110, panel.offsetHeight * 0.28) && !tutOn()) { panel.style.transform = ''; layer.close(); return; }
    panel.classList.add('settle'); panel.style.transform = '';
    setTimeout(() => panel.classList.remove('settle'), 470);
  };
  let sy = null, pd = 0;
  const startDrag = e => { if (e.target.closest('button, input, textarea, a')) return; sy = e.clientY; pd = 0; panel.classList.add('dragging'); panel.setPointerCapture(e.pointerId); };
  panel.querySelector('.sheet-grip').addEventListener('pointerdown', startDrag);
  const ttl = panel.querySelector('.sheet-title'); if (ttl) { ttl.style.touchAction = 'none'; ttl.addEventListener('pointerdown', startDrag); }
  panel.addEventListener('pointermove', e => { if (sy == null) return; pd = e.clientY - sy; follow(pd); });
  const endDrag = () => { if (sy == null) return; sy = null; release(pd); };
  panel.addEventListener('pointerup', endDrag); panel.addEventListener('pointercancel', endDrag);
  // 내용 끌어내리기 (터치): 스크롤이 맨 위일 때만
  let ty = null, pulling = false, base = 0, td = 0;
  panel.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || e.target.closest('.sheet-grip, .sheet-title, input[type=range]')) { ty = null; return; }
    ty = e.touches[0].clientY; pulling = false; td = 0;
  }, { passive: true });
  panel.addEventListener('touchmove', e => {
    if (ty == null) return;
    const y = e.touches[0].clientY;
    if (!pulling) {
      if (panel.scrollTop <= 0 && y - ty > 6) { pulling = true; base = y; panel.classList.add('dragging'); }
      else if (Math.abs(y - ty) > 6) { ty = null; return; } // 보통 스크롤
    }
    if (pulling) { e.preventDefault(); td = Math.max(0, y - base); follow(td); }
  }, { passive: false });
  const endPull = () => { if (pulling) { pulling = false; release(td); } ty = null; };
  panel.addEventListener('touchend', endPull); panel.addEventListener('touchcancel', endPull);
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
  textsize: '<path d="M3.5 18.5L8.5 6l5 12.5M5.4 14h6.2"/><path d="M14.5 18.5l3.2-7.5 3.2 7.5M15.6 16h4.2"/>',
  back: '<path d="M15 5 L8 12 L15 19"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  list: '<path d="M8 7h12M8 12h12M8 17h12"/><circle cx="4.5" cy="7" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="17" r="1"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  pencil: '<path d="M5 19l1-4L16 5l3 3L9 18z"/><path d="M14 7l3 3"/>',
  gear: '<path d="M10.3 3.5h3.4l.5 2.4 1.7.9 2.3-.9 1.7 2.9-1.8 1.6v2l1.8 1.6-1.7 2.9-2.3-.9-1.7.9-.5 2.4h-3.4l-.5-2.4-1.7-.9-2.3.9-1.7-2.9 1.8-1.6v-2L4.1 8.8l1.7-2.9 2.3.9 1.7-.9z" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.8"/>',
  people: '<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="10" r="2.4"/><path d="M3.5 19c.6-3.2 3-5 5.5-5s4.9 1.8 5.5 5M14 15.2c2.6-.6 5.4.6 6.3 3.8"/>',
  undo: '<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 010 10h-2"/>',
  swap: '<path d="M5 8h13M14.5 4.5L18 8l-3.5 3.5M19 16H6M9.5 12.5L6 16l3.5 3.5"/>',
  redo: '<path d="M15 7l4.5 4.5L15 16"/><path d="M19 11.5h-9a5 5 0 000 10h2"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2.5"/><path d="M5 15V6a1.5 1.5 0 011.5-1.5H15"/>',
  paste: '<rect x="5" y="5" width="14" height="15" rx="2.5"/><path d="M9 4h6v3H9z"/>',
  cut: '<circle cx="6.5" cy="17" r="2.5"/><circle cx="17.5" cy="17" r="2.5"/><path d="M8.5 15.5L18 4M15.5 15.5L6 4"/>',
  dup: '<rect x="4" y="4" width="10" height="10" rx="2"/><rect x="10" y="10" width="10" height="10" rx="2"/><path d="M15 13v4M13 15h4"/>',
  trash: '<path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4.5 4"/>',
  flip: '<path d="M12 3v18M9 6L4 18h5zM15 6l5 12h-5z"/>',
  layers: '<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>',
  box: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>',
  jar: '<path d="M8 3.5h8v3H8z"/><path d="M8 6.5c-2.5 1-3.5 2.5-3.5 5V18a2.5 2.5 0 002.5 2.5h10a2.5 2.5 0 002.5-2.5v-6.5c0-2.5-1-4-3.5-5"/>',
  board: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.3"/><circle cx="15" cy="13" r="1.3"/>',
  sofa: '<path d="M5 11V8a2 2 0 012-2h10a2 2 0 012 2v3"/><path d="M3 12a2 2 0 014 0v2h10v-2a2 2 0 014 0v5H3z"/><path d="M5 17v2M19 17v2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 01-8 0z"/><path d="M8 6H5a3 3 0 003 4M16 6h3a3 3 0 01-3 4M12 13v4M8.5 20h7"/>',
  chat: '<path d="M5 6.5h14a1.5 1.5 0 011.5 1.5v8A1.5 1.5 0 0119 17.5H10l-4 3v-3H5A1.5 1.5 0 013.5 16V8A1.5 1.5 0 015 6.5z"/>',
  share: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M5 12v6.5A1.5 1.5 0 006.5 20h11a1.5 1.5 0 001.5-1.5V12"/>',
  shelf: '<path d="M3.5 19.5h17"/><rect x="5" y="9" width="5" height="10" rx="1.6"/><rect x="13" y="6" width="5.5" height="13" rx="1.8"/>',
  vibe: '<rect x="8" y="4" width="8" height="16" rx="2.2"/><path d="M4.5 9v6M19.5 9v6M2 10.5v3M22 10.5v3"/>',
  sound: '<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9.5a4 4 0 010 5M17.8 7a7.5 7.5 0 010 10"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11.5l-2.5 4 2.5 4H5.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  send: '<path d="M12 19V6M6.5 11L12 5.5 17.5 11"/>',
  home: '<path d="M4 11.5L12 4.5l8 7"/><path d="M6.5 10v9.5h11V10"/>',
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
const reduceMotion = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
export function toggle(checked, onchange, label, { gesture } = {}) {
  const inp = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label || '' });
  inp.checked = !!checked;
  // 바뀐 값은 스위치 움직임이 끝난 뒤에 반영: 설정 화면처럼 값이 바뀌면 목록을 다시 그리는 곳에서
  // 스위치가 새것으로 바뀌어 버려 미끄러짐·몽글 움직임이 안 보이던 문제 (움직임 줄이기면 바로)
  let t = null;
  inp.addEventListener('change', () => {
    clearTimeout(t);
    if (reduceMotion()) { onchange(inp.checked); return; }
    // gesture: 아이폰 기울기 허용처럼 '누르는 그 순간'에 불러야 하는 일은 바로 하고, 화면 갱신만 늦춤
    if (gesture) gesture(inp.checked);
    t = setTimeout(() => onchange(inp.checked), 460);
  });
  return h('label', { class: 'switch' }, inp, h('span', { class: 'switch-track' }, h('span', { class: 'switch-knob' })));
}

// 단계 선택 (약함/보통/강함 + 사용자 지정)
export function segmented(options, value, onchange) {
  const wrap = h('div', { class: 'seg', role: 'radiogroup' });
  // 다시 그리지 않고 표시만 옮김: 색이 스르르 바뀌고 새로 고른 칸이 말랑하게 톡
  const btns = options.map(([k, label]) => h('button', { class: 'seg-btn' + (k === value ? ' on' : ''), role: 'radio', 'aria-checked': String(k === value), onclick: () => pick(k) }, label));
  const pick = k => {
    options.forEach(([kk], i) => { btns[i].classList.toggle('on', kk === k); btns[i].setAttribute('aria-checked', String(kk === k)); });
    const b = btns[options.findIndex(([kk]) => kk === k)];
    if (b && !reduceMotion()) b.animate([{ scale: '1' }, { scale: '1.08 0.92', offset: 0.3 }, { scale: '0.97 1.03', offset: 0.65 }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
    onchange(k);
  };
  wrap.append(...btns);
  return wrap;
}

// 앱 톤의 날짜 고르기 (브라우저 기본 달력 대신)
export function pickDate(value, { min, max, title = '날짜 고르기' } = {}) {
  return new Promise(res => {
    const sel = value ? parseYmd(value) : new Date();
    let picked = value || ymd();
    let y = sel.getFullYear(), m = sel.getMonth();
    const minD = min ? parseYmd(min) : null, maxD = max ? parseYmd(max) : null;
    const head = h('div', { class: 'dp-head' });
    const grid = h('div', { class: 'dp-grid', role: 'grid' });
    const draw = () => {
      const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
      const canPrev = !minD || new Date(y, m, 0) >= new Date(minD.getFullYear(), minD.getMonth(), 1);
      const canNext = !maxD || new Date(y, m + 1, 1) <= maxD;
      head.innerHTML = '';
      head.append(
        h('button', { class: 'icon-btn', 'aria-label': '이전 달', disabled: !canPrev, onclick: () => { m--; if (m < 0) { m = 11; y--; } draw(); } }, icon('back')),
        h('b', { class: 'dp-title' }, `${y}년 ${m + 1}월`),
        h('button', { class: 'icon-btn dp-next', 'aria-label': '다음 달', disabled: !canNext, onclick: () => { m++; if (m > 11) { m = 0; y++; } draw(); } }, icon('back')));
      grid.innerHTML = '';
      DOW.forEach((d, i) => grid.append(h('span', { class: 'dp-dow' + (i === 0 ? ' sun' : '') }, d)));
      for (let i = 0; i < first.getDay(); i++) grid.append(h('span'));
      for (let d = 1; d <= days; d++) {
        const dt = new Date(y, m, d), v = ymd(dt);
        const off = (minD && dt < minD) || (maxD && dt > maxD);
        // 누르면 바로 닫지 않고 고르기만 함 → '확인'으로 담음
        grid.append(h('button', { class: 'dp-day' + (v === picked ? ' on' : '') + (v === ymd() ? ' today' : '') + (dt.getDay() === 0 ? ' sun' : ''), disabled: off, 'aria-label': prettyDate(v), 'aria-pressed': String(v === picked), onclick: () => { picked = v; draw(); } }, d));
      }
    };
    let done = false;
    draw();
    // 아래: 왼쪽 '오늘'(오늘로 옮겨 고르기만), 오른쪽 '확인'
    const layer = sheet(h('div', { class: 'dp' }, head, grid,
      h('div', { class: 'dp-foot' },
        h('button', { class: 'btn ghost', onclick: () => { const t = new Date(); y = t.getFullYear(); m = t.getMonth(); picked = ymd(); draw(); } }, '오늘'),
        h('button', { class: 'btn primary dp-ok', onclick: () => { done = true; res(picked); layer.close(); } }, '확인'))), { title, onClose: () => { if (!done) res(null); } });
  });
}

// 편집 창: 위쪽 손잡이를 잡고 끌어내리면 손잡이만 남기고 접히고, 다시 끌어올리면 펴짐 (지도 앱의 아래 카드처럼)
// 손잡이는 보이는 막대보다 잡는 영역을 넓게 둠
export function dockSheet() {
  const grip = h('div', { class: 'dock-grip', role: 'button', tabindex: '0', 'aria-label': '편집 창 접기, 펴기' }, h('span', { class: 'dock-grip-bar' }));
  const body = h('div', { class: 'dock-scroll' });
  const card = h('div', { class: 'edit-dock' }, grip, body);
  // 끄는 동안 카드 높이가 손가락을 그대로 따라가고(위 공간도 실시간으로 넓어지고 좁아짐), 놓은 높이에 그대로 머묾.
  // 아주 낮게 내리면 손잡이만 남기고 접힘
  const GRIP = 30, maxH = () => Math.round(innerHeight * (innerWidth >= 900 ? 0.4 : 0.46));
  let sy = null, h0 = 0, moved = false, pid = null, want = null, raf = 0;
  const set = collapsed => {
    card.classList.toggle('collapsed', collapsed);
    if (!collapsed && card.style.maxHeight && parseFloat(card.style.maxHeight) < GRIP + 60) card.style.maxHeight = '';
    grip.setAttribute('aria-expanded', String(!collapsed));
  };
  const apply = () => { raf = 0; if (want != null) card.style.maxHeight = want + 'px'; };
  grip.addEventListener('pointerdown', e => {
    sy = e.clientY; moved = false; pid = e.pointerId; grip.setPointerCapture(e.pointerId);
    h0 = card.getBoundingClientRect().height; card.classList.add('dragging'); document.body.classList.add('dock-dragging'); card.classList.remove('collapsed'); card.style.maxHeight = h0 + 'px';
  });
  grip.addEventListener('pointermove', e => {
    if (sy == null || e.pointerId !== pid) return;
    const dy = e.clientY - sy; if (Math.abs(dy) > 5) moved = true;
    if (!moved) return;
    // 바로 적용: 다음 프레임의 그림(공간)이 새 높이를 보고 한 번만 그리게 (rAF로 미루면 그림이 옛 높이로 한 번, 새 높이로 또 한 번 그려졌음)
    want = Math.max(GRIP, Math.min(maxH(), h0 - dy)); apply();
  });
  const end = e => {
    if (sy == null || e.pointerId !== pid) return;
    sy = null; card.classList.remove('dragging'); document.body.classList.remove('dock-dragging');
    if (raf) { cancelAnimationFrame(raf); apply(); }
    const cur = card.getBoundingClientRect().height;
    if (!moved) { const col = h0 <= GRIP + 4; card.style.maxHeight = ''; set(!col); }
    else if (cur < GRIP + 60) { card.style.maxHeight = ''; set(true); }
    else set(false);
  };
  grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  grip.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); card.style.maxHeight = ''; set(!card.classList.contains('collapsed')); } });
  // 안의 내용이 바뀌어(가구 고르기 ↔ 고른 가구 설정 등) 카드 높이가 달라지면, 툭 바뀌지 않고 위아래로 스르르 이어지게
  let lastH = 0, anim = null, first = true;
  const ro = new ResizeObserver(() => { if (!anim) lastH = card.offsetHeight; });
  ro.observe(card);
  new MutationObserver(() => {
    if (first) { first = false; lastH = card.offsetHeight; return; }
    if (!card.isConnected || reduceMotion() || wide() || card.classList.contains('dragging') || card.classList.contains('collapsed')) { lastH = card.offsetHeight; return; }
    const from = lastH, to = card.offsetHeight;
    if (!from || Math.abs(from - to) < 2) { lastH = to; return; } // 같은 화면을 값만 바꿔 다시 그린 경우는 그대로
    // 다른 내용으로 바뀜: 새 내용은 살짝 떠오르며 나타남
    for (const c of body.children) c.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' });
    if (anim) anim.cancel();
    anim = card.animate([{ height: from + 'px', maxHeight: 'none' }, { height: to + 'px', maxHeight: 'none' }], { duration: 340, easing: 'cubic-bezier(.25,.9,.3,1.02)' });
    anim.onfinish = anim.oncancel = () => { anim = null; lastH = card.offsetHeight; };
    lastH = to;
  }).observe(body, { childList: true });
  return { card, body, collapse: set };
}
// 편집 창 열고 닫기: 아래에서 카드가 올라오고(병·방이 같이 부드럽게 작아짐), 닫을 땐 내려감. 위 막대는 위에서 내려옴
const wide = () => innerWidth >= 900;
// 편집 들어가기 전에 재 둠: 홈의 위 줄(이름)과 아래 버튼 줄 높이. 편집 창이 이 높이에서 시작하고 이 높이로 돌아오면
// 가운데 병·방 칸 크기가 툭 바뀌지 않고 이어짐
export function homeBars(root) {
  const hd = root.querySelector('.home-head'), bb = root.querySelector('.bottom-bar'), as = root.querySelector('.home-aside');
  return { head: hd ? hd.offsetHeight : 0, base: bb ? bb.offsetHeight : 0, aside: as ? as.offsetWidth : 0 };
}
export function dockIn(card, bar, from = {}) {
  if (reduceMotion()) return;
  const H = card.offsetHeight;
  if (wide()) {
    card.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1.04)' });
    // 넓은 화면: 오른쪽 패널이 들어오는 동안 병·방 칸도 같은 박자로 스르르 작아짐 (예전엔 툭 줄어듦)
    const hb = document.querySelector('.home-body');
    if (hb) hb.animate([{ marginRight: (from.aside || 0) + 'px', paddingBottom: (from.base || 0) + 'px' }, { marginRight: getComputedStyle(hb).marginRight, paddingBottom: '0px' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1.04)' });
  }
  else {
    card.animate([{ height: (from.base || 0) + 'px', maxHeight: 'none' }, { height: H + 'px', maxHeight: 'none' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1.04)' });
    for (const c of card.children) c.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], { duration: 460 });
  }
  if (bar) {
    const BH = bar.offsetHeight;
    bar.animate([{ height: (from.head || BH) + 'px', opacity: 0 }, { height: BH + 'px', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.9,.3,1)' });
  }
}
// 닫기: 카드가 아래 버튼 줄 높이까지 내려가고(위 막대는 이름 줄 높이로) 그 순간 홈 화면으로 바뀜 → 칸 크기가 그대로 이어짐
// 홈의 이름 줄·아래 버튼 줄이 다시 나타날 때 살짝 서서히
export function barsBack(root) {
  if (reduceMotion()) return;
  for (const el of root.querySelectorAll('.home-head, .bottom-bar')) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
}
export function dockOut(card, bar, done, to = {}) {
  // 움직임 없이 바로 닫을 때도 정리는 한 박자 뒤에: 부른 쪽이 dockOut 다음 줄에서 상태를 바꿔도 정리가 그 상태를 보게 (0.9.12)
  if (reduceMotion() || !card || !card.isConnected) { if (bar) bar.remove(); if (card) card.remove(); done && queueMicrotask(done); return; }
  const H = card.offsetHeight, dur = 300;
  let a;
  let hbA = null;
  if (wide()) {
    a = card.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: dur, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
    const hb = document.querySelector('.home-body');
    if (hb) hbA = hb.animate([{ marginRight: getComputedStyle(hb).marginRight, paddingBottom: '0px' }, { marginRight: (to.aside || 0) + 'px', paddingBottom: (to.base || 0) + 'px' }], { duration: dur, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
  }
  else {
    a = card.animate([{ height: H + 'px', maxHeight: 'none' }, { height: (to.base || 0) + 'px', maxHeight: 'none' }], { duration: dur, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' });
    for (const c of card.children) c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.6, fill: 'forwards' });
  }
  if (bar) { const BH = bar.offsetHeight; bar.animate([{ height: BH + 'px', opacity: 1 }, { height: (to.head || BH) + 'px', opacity: 0 }], { duration: dur, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'forwards' }); }
  a.onfinish = () => { if (bar) bar.remove(); card.remove(); done && done(); if (hbA) hbA.cancel(); };
}
