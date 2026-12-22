// 내 방: 병을 가득 채우면 열리는 공간. 병·보드판과 가구를 놓고 꾸밈
import { h, $ } from '../util.js';
import { BLD_WALLS, BLD_ROOFS, BLD_WINS, BLD_TOPS, bldOf, bldPreview } from '../art/building.js';
import { store, fullCount, fullCounts, ROOM_TIERS, capacityOf, YEAR, selectContainer, FILL } from '../store.js';
import { TEXTURES } from '../palette.js';
import { trackTexture } from './edit.js';
import { RoomScene, refKey, containersAll } from '../scene/room.js';
import { FURNITURE, CATS, WALLS, FLOORS, drawFurniture, itemBox, wallIsDark, FLOOR_Y } from '../art/furniture.js';
import { icon, toast, confirmBox, segmented, dockSheet, dockIn, dockOut, homeBars, barsBack, backGuard } from './kit.js';
import { unlock } from '../ach.js';
import { home, refreshHome } from './home.js';
import { startTour } from './tutorial.js';
import { applySpaceTone } from './bgtheme.js';
import * as sfx from '../audio.js';
import { uid } from '../util.js';
import { pickImage } from './images.js';
import { albumRows, openAlbum } from './album.js';
import { albumPhotos, RATIOS } from '../art/furniture.js';

export const room = { scene: null, host: null, view: 'jar', editing: false };
const R = () => store.state.room;

export function isOpen(need) {
  if (!need) return true;
  if (need.full) return fullCount() >= need.full;
  if (need.ach) return !!store.state.ach[need.ach];
  return true;
}
export function needText(need) {
  if (need.full) return `병(보드판)을 ${need.full}개 가득 채우면 열려요`;
  return '숨은 도전과제를 찾으면 열려요';
}

export function mountRoom() {
  if (room.scene) return room.scene;
  const stage = $('.stage', home.el);
  room.host = h('div', { class: 'room-host off', id: 'roomHost' });
  stage.append(room.host);
  room.scene = new RoomScene(room.host, {
    onOpen: it => openContainer(it),
    onSelect: it => dock && renderDock(it),
    onAlbum: it => { const n = (FURNITURE[it.type] || {}).name || '앨범'; if (albumPhotos(it).length) openAlbum(it, { title: n }); else if (!it.type.startsWith('frame')) toast(`편집에서 ${n}에 사진을 넣을 수 있어요`); }, // 사진 없는 액자는 예전처럼 흔들리기만
    onChange: () => {},
    onAchieve: key => unlock(key),
  });
  room.scene.setItems(R().items);
  store.save();
  document.body.classList.add('room-open');
  return room.scene;
}

// 글자·버튼 색은 화면 전체 바탕(공간 바탕색)을 따름. 방은 그 안의 무대일 뿐
function tone() { applySpaceTone(home.el, store.space(home.year), home.scene); }

export function roomSub() {
  const n = fullCount(), next = ROOM_TIERS.find(t => t.need > n);
  return `내 방, 가득 찬 병 ${n}개`;
}

// 방 ↔ 병 화면 전환 (병을 누르면 그 병으로 확대해 들어감)
export function setView(v, { it = null, animate = true } = {}) {
  if (!room.scene) return;
  const sh = $('#sceneHost'), rh = room.host, sc = room.scene;
  const reduce = store.state.settings.reduceMotion;
  if (v === 'jar') {
    if (it && it.ref) {
      if (it.ref.year !== home.year) { home.year = it.ref.year; }
      const sp = store.space(it.ref.year);
      if (it.ref.jarId) selectContainer(sp, it.ref.jarId);
      refreshHome('space');
    }
    home.scene.paused = false;
    sh.classList.remove('off');
    if (animate && !reduce && it) {
      const r = sc.screenRect(it), hr = rh.getBoundingClientRect();
      const cx = r.left + r.width / 2 - hr.left, cy = r.top + r.height / 2 - hr.top, k = (hr.height * 0.9) / r.height;
      rh.style.transformOrigin = `${cx}px ${cy}px`;
      rh.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${k})`, opacity: 0 }], { duration: 560, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { rh.classList.add('off'); sc.stop(); };
      sh.animate([{ transform: `translate(${cx - hr.width / 2}px, ${cy - hr.height / 2}px) scale(${1 / k})`, opacity: 0 }, { offset: 0.4, opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.3,.7,.2,1)' });
    } else { rh.classList.add('off'); sc.stop(); }
  } else {
    if (home.year !== YEAR()) { home.year = YEAR(); refreshHome('space'); }
    const sp = store.space(home.year);
    const cur = sc.itemFor({ year: home.year, jarId: sp.activeJar });
    rh.classList.remove('off'); sc.resize(); sc.start();
    if (cur && sc.w) { const vw = sc.w / sc.scale; if (cur.x < sc.panX + 30 || cur.x > sc.panX + vw - 30) sc.centerOn(cur); }
    if (animate && !reduce && cur) {
      const r = sc.screenRect(cur), hr = rh.getBoundingClientRect();
      const cx = r.left + r.width / 2 - hr.left, cy = r.top + r.height / 2 - hr.top, k = (hr.height * 0.9) / r.height;
      rh.style.transformOrigin = `${cx}px ${cy}px`;
      rh.animate([{ transform: `scale(${k})`, opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.3,.7,.2,1)' });
      sh.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${cx - hr.width / 2}px, ${cy - hr.height / 2}px) scale(${1 / k})`, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { sh.classList.add('off'); home.scene.paused = true; };
    } else { sh.classList.add('off'); home.scene.paused = true; }
  }
  room.view = v; R().view = v; store.save();
  // 병 안에 들어와 있는 동안 안드로이드 뒤로가기 = 왼쪽 위 '방으로' 버튼
  if (v === 'jar') { if (!room.backG || !room.backG.active) room.backG = backGuard(() => { room.backG = null; setView('room'); }); }
  else if (room.backG) { const g = room.backG; room.backG = null; g.release(); }
  document.body.dataset.view = v;
  updateHead();
  if (v === 'room') tone(); else refreshHome('space');
}

export function updateHead() {
  const sub = $('#homeSub'); if (!sub) return;
  if (room.view === 'room') { sub.textContent = roomSub(); return; }
  sub.textContent = '';
  sub.append(`${home.year}, `, h('span', { class: 'count', id: 'deedCount' }, ''));
  refreshHome();
}

function openContainer(it) {
  sfx.tick && sfx.tick();
  setView('jar', { it });
}

// 처음 방이 열릴 때: 병이 작아지며 방이 그려지고, 책상 하나 위에 병이 놓임
export async function playUnlock() {
  if (room.unlocking) return;
  room.unlocking = true;
  try { await playUnlockInner(); } finally { room.unlocking = false; }
}
async function playUnlockInner() {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // 열려 있는 창이 닫히고 요소가 병에 떨어질 때까지 기다림
  for (let i = 0; i < 600 && (document.querySelector('.sheet-wrap, .page, .dialog-wrap, .zoom') || document.body.classList.contains('editing')); i++) await wait(250);
  await wait(1300);
  const sp = store.space(YEAR());
  // 처음 열린 방: 책상 하나와 창문 하나, 그리고 가득 채운 병(보드판)
  if (!R().items.some(i => i.type === 'desk')) {
    const desk = { id: uid(), type: 'desk', preset: 0, size: 1, x: 190, y: FLOOR_Y, seed: 3 };
    R().items.push(desk);
    // 가득 찬 칸(가득 찬 게 여럿이면 가장 먼저 찬 것): 보드판이면 벽에, 병이면 책상 위에
    const cur = sp.jars.find(j => j.id === sp.activeJar) || sp.jars[sp.jars.length - 1];
    const full = sp.jars.find(j => store.elementsOf(YEAR()).filter(e => e.jarId === j.id && !e.empty).length >= FILL) || cur;
    if (full.kind === 'board') {
      R().items.push({ id: uid(), type: 'window', preset: 0, size: 1, x: 296, y: 250, seed: 4 });
      R().items.push({ id: uid(), type: 'board', ref: { year: YEAR(), jarId: full.id }, s: 1, x: 130, y: 236, seed: 5 });
    } else {
      R().items.push({ id: uid(), type: 'window', preset: 0, size: 1, x: 236, y: 250, seed: 4 });
      R().items.push({ id: uid(), type: 'jar', ref: { year: YEAR(), jarId: full.id }, s: 1, x: 154, y: FLOOR_Y - 96, parent: desk.id, dx: -36, seed: 5 });
    }
  }
  const sc = mountRoom();
  sc.setItems(R().items); store.save();
  const sh = $('#sceneHost'), rh = room.host;
  const reduce = store.state.settings.reduceMotion;
  const target = sc.items.find(i => i.type === 'jar' && i.parent) || sc.items.find(i => i.type === 'board') || sc.items.find(i => i.ref);
  sc.revealTarget = target;
  rh.classList.remove('off'); sc.resize(); sc.reveal = reduce ? 1 : 0; sc.start();
  if (target) sc.centerOn(target);
  if (!reduce && target) {
    const r = sc.screenRect(target), hr = rh.getBoundingClientRect();
    const cx = r.left + r.width / 2 - hr.left, cy = r.top + r.height / 2 - hr.top, k = (hr.height * 0.9) / r.height;
    sh.style.zIndex = 2;
    // 병이 작아지는 동안 방이 바닥부터 그려지고, 다 그려지면 병이 방 속 병으로 스며듦
    const shrink = sh.animate([{ transform: 'none' }, { transform: `translate(${cx - hr.width / 2}px, ${cy - hr.height / 2}px) scale(${1 / k})` }], { duration: 1200, easing: 'cubic-bezier(.55,0,.25,1)', fill: 'forwards' });
    await wait(450);
    const t0 = performance.now();
    await new Promise(res => { const f = t => { const p = Math.min(1, (t - t0) / 1700); sc.reveal = p; if (p < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    await shrink.finished.catch(() => {});
    await sh.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.catch(() => {});
    sh.getAnimations().forEach(a => a.cancel()); sh.style.zIndex = '';
    const desk = sc.items.find(i => i.type === 'desk'); if (desk) sc.rtOf(desk).sqv -= 9;
    if (target) sc.rtOf(target).sqv -= 6;
  }
  sc.reveal = 1;
  sh.classList.add('off'); home.scene.paused = true;
  room.view = 'room'; R().view = 'room'; R().seen = true; store.save();
  document.body.dataset.view = 'room'; updateHead(); tone();
  sfx.chime && sfx.chime();
  { const c = fullCounts(); if (c.jar) unlock('fullJar'); if (c.board) unlock('fullBoard'); }
  await wait(400);
  const ok = await confirmBox('가득 채운 병을 둘 나만의 방이 생겼어요. 가구를 놓고 벽지와 바닥을 골라 꾸며 보세요. 이제 마음, 보드판 크기 조절과 두 손가락 확대도 쓸 수 있어요.', { title: '내 방이 해금됐어요!', ok: '둘러보기', cancel: '나중에' });
  if (ok) startTour(ROOM_TOUR);
}

const ROOM_TOUR = [
  { sel: '#roomHost', text: '가득 채운 병이 책상 위에 놓였어요.\n병을 톡 누르면 병 안으로 들어가요.\n창문을 누르면 바깥 계절이 살짝 들어와요.', next: true },
  { sel: '#btnEdit > *', all: true, square: true, text: '편집에서 가구, 소품을 놓고\n벽지와 바닥을 바꿔요.', next: true },
  { sel: '#fab', text: '+를 누르면 지금 채우는 병으로\n들어가서 마음을 담아요.', next: true },
  { sel: '#homeSub', text: '병을 더 채우면 새 가구가 열리고\n방도 점점 넓어져요.', next: true },
];

export function onTier(tier) {
  unlock(tier >= 3 ? 'room3' : 'room2');
  if (room.scene) { room.scene.clampPan(); room.scene.bgCache = null; }
  toast(tier >= 3 ? '방이 가장 넓어졌어요! 가장 작게 줄인 뒤 편집을 누르면 건물도 꾸밀 수 있어요' : '방이 넓어졌어요! 두 손가락으로 줄여 보면 우리 집이 보여요');
  updateHead();
}

// ── 방 꾸미기 ─────────────────────────────────────────────
let bar = null, dock = null, dockCard = null, tab = 'furn', backup = null, roomBars = {};
// 방 꾸미기 실행 취소/다시 실행: 손을 뗀 뒤 방 상태(가구 자리·크기·모양, 벽지, 바닥)가 바뀌었으면 한 단계로 기록.
// 저장하거나 취소할 때까지 유지 (병 꾸미기와 같은 방식)
const hist = { stack: [], i: -1, t: 0 };
// 질감은 내 공간 전체(모든 해)에 같이
const texMap = () => Object.fromEntries(store.years().map(y => [y, store.space(y).texture]));
const setTexAll = v => { for (const y of store.years()) store.space(y).texture = typeof v === 'string' ? v : (v[y] || store.space(y).texture); };
const snap = () => JSON.stringify({ items: room.scene.items, wall: R().wall, floor: R().floor, bld: R().bld || null, tex: texMap() }, (k, v) => typeof v === 'number' ? Math.round(v * 2) / 2 : v);
function histReset() { hist.stack = [snap()]; hist.i = 0; updHist(); }
function histCheck() {
  clearTimeout(hist.t);
  // 떨어지는 소품이 자리를 잡은 뒤에 기록
  hist.t = setTimeout(() => {
    if (!room.editing) return;
    const cur = snap(); if (cur === hist.stack[hist.i]) return;
    hist.stack = hist.stack.slice(0, hist.i + 1); hist.stack.push(cur); hist.i++;
    if (hist.stack.length > 80) { hist.stack.shift(); hist.i--; }
    updHist();
  }, 650);
}
function histGo(d) {
  const j = hist.i + d; if (j < 0 || j >= hist.stack.length) return;
  clearTimeout(hist.t);
  hist.i = j; const st = JSON.parse(hist.stack[j]), sc = room.scene;
  R().wall = st.wall; R().floor = st.floor; R().bld = st.bld || undefined; if (st.tex) { setTexAll(st.tex); sc.invalidate(); }
  sc.sel = null; sc.setItems(st.items); sc.bgCache = null; tone(); renderDock(null);
  // 되돌린 상태가 자리 잡으며 숫자가 조금 달라져도 새 단계로 치지 않게
  setTimeout(() => { if (room.editing && hist.i === j) hist.stack[j] = snap(); }, 700);
  updHist();
}
function updHist() {
  if (!bar) return;
  const u = bar.querySelector('#roomUndo'), r = bar.querySelector('#roomRedo');
  if (u) u.disabled = hist.i <= 0; if (r) r.disabled = hist.i >= hist.stack.length - 1;
}
const onEditInput = e => { if (room.editing && (e.type !== 'pointerup' || !e.target.closest('.edit-bar'))) histCheck(); };
export function isRoomEditing() { return room.editing; }

export function enterRoomEdit() {
  if (room.editing || room.unlocking || document.body.classList.contains('editing')) return;
  const sc = room.scene;
  // 건물 단계(가장 작게 줄인 상태)에서 편집: 3단계 방이면 건물 꾸미기, 아니면 방 꾸미기로 (0.9.17)
  const atBld = sc.atBld;
  room.bmode = atBld && (R().tier || 1) >= 3;
  if (atBld && !room.bmode) { toast('방이 가장 넓어지면 건물도 꾸밀 수 있어요'); sc.animZoom(sc.stopZ() || 1); }
  room.editing = true;
  backup = JSON.stringify({ items: R().items, wall: R().wall, floor: R().floor, bld: R().bld || null, tex: texMap() });
  sc.setItems(JSON.parse(JSON.stringify(R().items)));
  sc.editing = !room.bmode; sc.sel = null;
  roomBars = homeBars(home.el);
  document.body.classList.add('editing', 'room-editing');
  bar = h('div', { class: 'edit-bar' },
    h('button', { class: 'btn ghost small', onclick: () => exitRoomEdit(false) }, '취소'),
    h('div', { class: 'edit-hist' },
      h('button', { class: 'icon-btn', id: 'roomUndo', 'aria-label': '실행 취소', onclick: () => histGo(-1) }, icon('undo')),
      h('button', { class: 'icon-btn', id: 'roomRedo', 'aria-label': '다시 실행', onclick: () => histGo(1) }, icon('redo'))),
    h('span', { class: 'edit-label' }, room.bmode ? '건물 꾸미기' : '방 꾸미기'),
    h('button', { class: 'btn primary small', onclick: () => exitRoomEdit(true) }, '저장'));
  const ds = dockSheet(); dock = ds.body; dockCard = ds.card; dockCard.classList.add('room-dock');
  home.el.append(bar, dockCard);
  renderDock(null);
  dockIn(dockCard, bar, roomBars);
  histReset(); setTimeout(() => { if (room.editing && hist.stack.length === 1) hist.stack[0] = snap(); }, 700); // 처음 상태 (소품이 자리 잡은 뒤로 다듬음)
  document.addEventListener('pointerup', onEditInput, true); document.addEventListener('change', onEditInput, true);
  roomEditG = backGuard(() => { roomEditG = null; if (room.editing) exitRoomEdit(false); }); // 뒤로가기 = 취소
}
let roomEditG = null;

function exitRoomEdit(save) {
  if (roomEditG) { const g = roomEditG; roomEditG = null; g.release(); }
  const sc = room.scene;
  document.removeEventListener('pointerup', onEditInput, true); document.removeEventListener('change', onEditInput, true);
  clearTimeout(hist.t); hist.stack = []; hist.i = -1;
  if (save) { R().items = sc.items; toast(room.bmode ? '건물을 저장했어요' : '방을 저장했어요'); }
  else { const b = JSON.parse(backup); R().wall = b.wall; R().floor = b.floor; R().bld = b.bld || undefined; if (b.tex) { setTexAll(b.tex); sc.invalidate(); } }
  room.bmode = false;
  store.emit('space'); // 질감이 바뀌었을 수 있어 병 그림도 새로
  sc.editing = false; sc.sel = null; sc.bgCache = null;
  sc.setItems(R().items);
  store.save();
  // 편집 상태를 먼저 끔: '움직임 줄이기'면 dockOut이 움직임 없이 바로 정리 함수를 부르는데,
  // 예전엔 그때 아직 room.editing이 true라 위 이름 줄/아래 버튼 줄이 안 돌아왔음 (0.9.12)
  room.editing = false;
  dockOut(dockCard, bar, () => { if (!room.editing) { document.body.classList.remove('editing', 'room-editing'); barsBack(home.el); } }, roomBars);
  bar = dock = dockCard = null;
  tone();
}

function preview(type, preset = 0, size = 52) {
  const c = h('canvas', { class: 'fur-prev', width: size * 2, height: size * 2 });
  const d = FURNITURE[type], b = itemBox({ type, size: 1 });
  const x = c.getContext('2d'), k = Math.min((size * 2 - 8) / b.w, (size * 2 - 8) / (b.h || 1), 1.4);
  x.translate(size, size); x.scale(k, k); x.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
  drawFurniture(x, { type, preset, seed: 3 }, 0, {});
  return c;
}

// 건물 꾸미기 (3단계, 건물 단계에서 편집을 누르면): 벽면, 지붕, 창문, 꼭대기 장식
const BLD_PARTS = [['wall', '벽면', BLD_WALLS], ['roof', '지붕', BLD_ROOFS], ['win', '창문', BLD_WINS], ['top', '장식', BLD_TOPS]];
function renderBldDock() {
  const sc = room.scene, b = bldOf(R());
  dock.append(h('div', { class: 'dock-inner bld-dock' },
    ...BLD_PARTS.map(([part, lbl, list]) => h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, lbl),
      h('div', { class: 'preset-row' }, ...list.filter(o => !o.need || store.state.ach[o.need] || b[part] === o.id).map(o => h('button', { class: 'preset' + (b[part] === o.id ? ' on' : ''), onclick: () => {
        R().bld = { ...bldOf(R()), [part]: o.id }; sc.bgCache = null; renderDock(null);
      } }, bldPreview(part, o.id, R(), 26), h('span', {}, o.name)))))),
    h('p', { class: 'muted small' }, '건물은 방을 가장 작게 줄였을 때 보여요. 저장을 눌러야 그대로 남아요.')));
}

function renderDock(sel) {
  if (!dock) return;
  dock.innerHTML = '';
  const sc = room.scene;
  if (room.bmode) return renderBldDock();
  if (sel) {
    const d = FURNITURE[sel.type];
    const name = sel.type === 'jar' ? `${sel.ref.year}년 ${jarNo(sel.ref)}번째 병` : sel.type === 'board' ? `${sel.ref.year}년 보드판` : d.name;
    const rows = [];
    if (d && d.presets.length > 1) rows.push(h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '모양'),
      h('div', { class: 'preset-row' }, ...d.presets.map((p, i) => h('button', { class: 'preset' + ((sel.preset || 0) === i ? ' on' : ''), onclick: () => { sel.preset = i; renderDock(sel); } }, preview(sel.type, i, 26), h('span', {}, p.name))))));
    // 액자: 내 사진 넣기 (사진을 넣으면 '모양'은 액자 테두리 색만 바뀜)
    if (d && d.album) rows.push(...albumRows(sel, () => renderDock(sel), () => { sc.rtOf(sel).sqv -= 4; }, d.name));
    else if (d && d.photo) rows.push(h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '사진'),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn small', onclick: () => pickImage({ title: '액자에 넣을 사진' }).then(ids => { if (ids && ids[0]) { sel.img = ids[0]; sc.rtOf(sel).av += 2; renderDock(sel); } }) }, sel.img ? '사진 바꾸기' : '사진 넣기'),
        sel.img ? h('button', { class: 'btn small ghost', onclick: () => { sel.img = null; renderDock(sel); } }, '사진 빼기') : null)));
    if (d && d.ratio) rows.push(h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '비율'),
      segmented(RATIOS, sel.ratio || d.ratioDef || '1:1', v => { sel.ratio = v; sc.resizeItem(sel, sel.size ?? 1); renderDock(sel); })));
    if (d && d.sizes) rows.push(h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '크기'),
      segmented([['0', '작게'], ['1', '보통'], ['2', '크게']], String(sel.size ?? 1), v => { sc.resizeItem(sel, +v); })));
    if (sel.ref) {
      const r = h('input', { type: 'range', min: 0.6, max: 1.6, step: 0.05, value: sel.s || 1 });
      r.addEventListener('input', () => { sel.s = +r.value; });
      r.addEventListener('change', () => { if (sc.mountOf(sel) === 'object') sc.dropObject(sel); });
      rows.push(h('div', { class: 'dock-row' }, h('span', { class: 'dock-lbl' }, '크기'), h('div', { class: 'slider-row' }, h('span', {}, '작게'), r, h('span', {}, '크게'))));
    }
    dock.append(h('div', { class: 'dock-inner' },
      h('div', { class: 'dock-head' }, h('span', { class: 'dock-title' }, name), h('button', { class: 'btn tiny ghost', onclick: () => sc.select(null) }, '완료')),
      ...rows,
      h('div', { class: 'dock-actions room-acts' },
        d && d.mount !== 'hang' ? h('button', { class: 'act', onclick: () => { sel.flip = !sel.flip; sc.rtOf(sel).sqv -= 5; } }, icon('flip'), '뒤집기') : null,
        h('button', { class: 'act', onclick: () => { sc.bringFront(sel); toast('맨 앞으로 옮겼어요'); } }, icon('layers'), '맨 앞으로'),
        h('button', { class: 'act', onclick: () => { sc.removeItem(sel); renderDock(null); } }, icon('box'), sel.ref ? '보관함으로' : '치우기'))));
    return;
  }
  const tabs = [...CATS, ['jars', '내 병'], ['bg', '벽지, 바닥'], ['tex', '질감']];
  const body = h('div', { class: 'cat-grid' });
  if (tab === 'tex') {
    // 질감: 방이 열리면 여기서 (내 공간의 모든 병, 보드판, 방에 같이)
    body.className = 'bg-pick';
    body.append(h('div', { class: 'dock-sub' }, '질감'), segmented(Object.entries(TEXTURES).map(([k, v]) => [k, v.name]), store.space(YEAR()).texture, v => {
      trackTexture(v); setTexAll(v); sc.invalidate(); sc.bgCache = null; store.save();
    }));
  } else if (tab === 'bg') {
    body.className = 'bg-pick';
    body.append(h('div', { class: 'dock-sub' }, '벽지'), h('div', { class: 'swatch-row' }, ...WALLS.filter(w => !w.secret || isOpen(w.need) || R().wall === w.id).map(w => {
      const open = isOpen(w.need);
      return h('button', { class: 'wall-sw' + (R().wall === w.id ? ' on' : '') + (open ? '' : ' locked'), style: `--c:${w.c};--c2:${w.stripe || w.dot || w.lower || w.check || w.c}`, onclick: () => { if (!open) return toast(needText(w.need)); R().wall = w.id; sc.bgCache = null; tone(); renderDock(null); } }, open ? '' : icon('lock'), h('span', {}, w.name));
    })), h('div', { class: 'dock-sub' }, '바닥'), h('div', { class: 'swatch-row' }, ...FLOORS.map(f => {
      const open = isOpen(f.need);
      return h('button', { class: 'floor-sw fl-' + f.id + (R().floor === f.id ? ' on' : '') + (open ? '' : ' locked'), onclick: () => { if (!open) return toast(needText(f.need)); R().floor = f.id; sc.bgCache = null; renderDock(null); } }, open ? '' : icon('lock'), h('span', {}, f.name));
    })));
  } else if (tab === 'jars') {
    const list = containersAll();
    const hidden = list.filter(c => { const it = sc.items.find(i => i.ref && refKey(i.ref) === c.key); return it && it.hidden; });
    if (!hidden.length) body.append(h('p', { class: 'muted small empty-note wide-note' }, h('span', {}, '모든 병이 방에 나와 있어요.', h('br'), '병을 골라 ', h('span', { class: 'nowrap' }, "'보관함으로'"), '를 누르면 여기로 들어와요.')));
    for (const c of hidden) body.append(h('button', { class: 'cat-item', onclick: () => {
      const it = sc.items.find(i => i.ref && refKey(i.ref) === c.key); it.hidden = false; const vw = sc.w / sc.scale; it.x = sc.panX + vw / 2; it.y = it.type === 'board' ? 160 : 120; if (sc.mountOf(it) === 'object') sc.dropObject(it); sc.select(it);
    } }, icon(c.board ? 'board' : 'jar'), h('span', {}, c.board ? `${c.year} 보드판` : `${c.year}, ${c.n}번째 병`)));
  } else {
    for (const [type, d] of Object.entries(FURNITURE)) {
      if (d.cat !== tab) continue;
      if (d.secret && !isOpen(d.need)) continue; // 시크릿 소품은 열리기 전엔 안 보임
      const open = isOpen(d.need);
      body.append(h('button', { class: 'cat-item' + (open ? '' : ' locked'), onclick: () => { if (!open) return toast(needText(d.need)); sc.addItem(type); sfx.tick && sfx.tick(); } },
        open ? preview(type) : h('span', { class: 'cat-lock' }, icon('lock')), h('span', {}, open ? d.name : '?')));
    }
  }
  dock.append(h('div', { class: 'dock-inner' },
    h('div', { class: 'room-tabs', role: 'tablist' }, ...tabs.map(([k, n]) => h('button', { class: 'chip' + (tab === k ? ' on' : ''), role: 'tab', onclick: () => { tab = k; renderDock(null); } }, n))),
    h('p', { class: 'muted small' }, tab === 'tex' ? '병, 보드판, 마음에 입히는 그림 느낌이에요. 내 공간 전체에 같이 바뀌고, 저장을 눌러야 그대로 남아요.' : tab === 'bg' ? '벽지와 바닥은 저장을 눌러야 그대로 남아요.' : '눌러서 방에 놓아요. 방의 물건은 톡 눌러 고른 뒤 끌어서 옮겨요. 병, 소품은 놓은 곳 아래 가구 위에 얹혀요.' + tierHint()),
    body));
}
function tierHint() {
  const n = fullCount(), next = ROOM_TIERS.find(t => t.need > n);
  return next ? ` 병을 ${next.need - n}개 더 가득 채우면 방이 넓어져요.` : '';
}
function jarNo(ref) { const sp = store.space(ref.year); return sp.jars.findIndex(j => j.id === ref.jarId) + 1; }
