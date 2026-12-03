// 내 선행 목록·달력 (내 공간에서만)
import { h, ymd, parseYmd, DOW, pad } from '../util.js';
import { store } from '../store.js';
import { displayKind } from '../palette.js';
import { drawElement } from '../art/elements.js';
import { fontFamily, paperColor } from '../art/sprites.js';
import { page, segmented, icon } from './kit.js';
import { openZoom } from './zoom.js';
import { home } from './home.js';
import { openEditRecord, deleteRecord, openFill } from './add.js';

export function miniEl(el, size = 44, mode) {
  const sp = store.space(home.year);
  const kind = displayKind(el.kind, mode || sp.mode);
  const c = h('canvas', { class: 'mini-el', width: size * 2, height: size * 2, style: { width: size + 'px', height: size + 'px' } });
  const ctx = c.getContext('2d'); ctx.translate(size, size); ctx.scale(2, 2);
  ctx.globalAlpha = el.empty ? 0.45 : 1;
  drawElement(ctx, el, kind, size * 0.36, { texture: sp.texture, face: sp.face, font: fontFamily(), paper: paperColor(), text: false });
  c.dataset.kind = kind;
  return c;
}

function openFromMini(el, canvas) {
  if (el.empty) { openFill(el); return; }
  const r = canvas.getBoundingClientRect();
  const sp = store.space(home.year);
  openZoom(el, { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width * 0.36, a: 0, kind: canvas.dataset.kind, flip: 1 }, {
    texture: sp.texture, face: sp.face,
    actions: store.isReadOnlyYear(home.year) ? [] : [{ label: '수정', fn: () => openEditRecord(el) }, { label: '삭제', cls: 'danger-text', fn: () => deleteRecord(el) }],
  });
}

function sorted(mode) {
  const els = store.elementsOf(home.year);
  const real = els.filter(e => !e.empty), empty = els.filter(e => e.empty);
  if (mode === 'abc') real.sort((a, b) => (a.title || a.body).localeCompare(b.title || b.body, 'ko'));
  else if (mode === 'added') real.sort((a, b) => a.createdAt - b.createdAt);
  else real.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  return [...real, ...empty];
}

function listView(state) {
  const wrap = h('div', { class: 'rec-list' });
  const render = () => {
    wrap.innerHTML = '';
    wrap.append(segmented([['recent', '최근순'], ['added', '추가한 순'], ['abc', '가나다순']], state.sort, v => { state.sort = v; render(); }));
    const items = sorted(state.sort);
    if (!items.length) { wrap.append(h('div', { class: 'empty-note' }, '아직 담은 선행이 없어요. + 버튼으로 첫 선행을 담아 보세요.')); return; }
    const ul = h('ul', { class: 'rec-ul' });
    for (const e of items) {
      const m = miniEl(e);
      ul.append(h('li', {}, h('button', { class: 'rec-item' + (e.empty ? ' empty' : ''), onclick: () => openFromMini(e, m) }, m,
        h('div', { class: 'rec-text' },
          h('div', { class: 'rec-title' }, e.empty ? '빈 요소 · 눌러서 채우기' : e.title || e.body),
          !e.empty && e.title && e.body ? h('div', { class: 'rec-body' }, e.body) : null),
        h('div', { class: 'rec-date' }, e.empty ? '' : e.date.slice(5).replace('-', '.')))));
    }
    wrap.append(ul);
  };
  render();
  return wrap;
}

function calendarView(state) {
  const wrap = h('div', { class: 'cal' });
  const render = () => {
    wrap.innerHTML = '';
    const y = state.y, m = state.m;
    const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
    const els = store.elementsOf(home.year).filter(e => !e.empty);
    const byDay = {};
    for (const e of els) { const d = parseYmd(e.date); if (d.getFullYear() === y && d.getMonth() === m) (byDay[d.getDate()] = byDay[d.getDate()] || []).push(e); }
    const minM = 0, maxM = home.year < new Date().getFullYear() ? 11 : new Date().getMonth();
    wrap.append(h('div', { class: 'cal-head' },
      h('button', { class: 'icon-btn', 'aria-label': '이전 달', disabled: m <= minM, onclick: () => { state.m--; state.sel = null; render(); } }, icon('back')),
      h('div', { class: 'cal-title' }, `${y}년 ${m + 1}월`),
      h('button', { class: 'icon-btn flip', 'aria-label': '다음 달', disabled: m >= maxM, onclick: () => { state.m++; state.sel = null; render(); } }, icon('back'))));
    const grid = h('div', { class: 'cal-grid' });
    DOW.forEach((d, i) => grid.append(h('div', { class: 'cal-dow' + (i === 0 ? ' sun' : '') }, d)));
    for (let i = 0; i < first.getDay(); i++) grid.append(h('div', {}));
    const today = ymd();
    for (let d = 1; d <= days; d++) {
      const list = byDay[d] || [];
      const key = `${y}-${pad(m + 1)}-${pad(d)}`;
      const cell = h('button', { class: 'cal-day' + (key === today ? ' today' : '') + (state.sel === d ? ' sel' : '') + (list.length ? ' has' : ''), onclick: () => { state.sel = d; render(); } },
        h('span', { class: 'cal-num' }, d));
      if (list.length) {
        const st = h('div', { class: 'cal-stack' });
        list.slice(0, 3).forEach((e, i) => { const mm = miniEl(e, 30); mm.style.setProperty('--i', i); st.append(mm); });
        cell.append(st);
        if (list.length > 3) cell.append(h('span', { class: 'cal-more' }, '+' + (list.length - 3)));
      }
      grid.append(cell);
    }
    wrap.append(grid);
    if (state.sel) {
      const list = byDay[state.sel] || [];
      const box = h('div', { class: 'cal-daylist' }, h('h3', {}, `${m + 1}월 ${state.sel}일`));
      if (!list.length) box.append(h('p', { class: 'muted' }, '이날 담은 선행이 없어요.'));
      for (const e of list) { const mm = miniEl(e, 40); box.append(h('button', { class: 'rec-item', onclick: () => openFromMini(e, mm) }, mm, h('div', { class: 'rec-text' }, h('div', { class: 'rec-title' }, e.title || e.body)))); }
      wrap.append(box);
    }
  };
  render();
  return wrap;
}

export function openRecords(tab = 'list') {
  const now = new Date();
  const state = { tab, sort: 'recent', y: home.year, m: home.year < now.getFullYear() ? 11 : now.getMonth(), sel: home.year === now.getFullYear() ? now.getDate() : null };
  const body = h('div', { class: 'records' });
  const content = h('div');
  const render = () => { content.innerHTML = ''; content.append(state.tab === 'list' ? listView(state) : calendarView(state)); };
  body.append(segmented([['list', '목록'], ['cal', '달력']], state.tab, v => { state.tab = v; render(); }), content);
  render();
  const unsub = store.subscribe(w => { if (w === 'elements') render(); });
  page('내 선행', body, { onClose: unsub });
}

// 넓은 화면(패드·펼친 폴더블)에서 옆에 늘 보이는 달력+최근 목록
export function recordsAside() {
  const now = new Date();
  const state = { sort: 'recent', y: home.year, m: home.year < now.getFullYear() ? 11 : now.getMonth(), sel: null };
  return h('div', { class: 'aside-inner' }, h('h2', { class: 'aside-title' }, '이번 달'), calendarView(state), h('h2', { class: 'aside-title' }, '최근 담은 선행'), listView(state));
}
