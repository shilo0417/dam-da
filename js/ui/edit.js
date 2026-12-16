// 편집 모드: 배치·꾸미기, 실행 취소/다시 실행, 복사·붙여넣기·잘라내기·복제. 저장해야 반영됨.
import { h, $, uid, clamp } from '../util.js';
import { store, history, YEAR, touch, fillProgress, newContainer, selectContainer, jarReal, FILL } from '../store.js';
import { PALETTE, KINDS, KIND_ORDER, JAR_SKINS, BOARD_SKINS, TEXTURES, OPACITY, displayKind, RANDOM_COLOR, randomColor, RANDOM_BG, kindsFor, JAR_CAP_MUL } from '../palette.js';
import { icon, toast, confirmBox, segmented, toggle, sheet, dockSheet, dockIn, dockOut, homeBars, barsBack, backGuard } from './kit.js';
import { home, refreshHome } from './home.js';
import { kindIcon, openEditRecord, deleteRecord, skinPicker } from './add.js';
import { pickImage } from './images.js';
import { FACE_TYPES } from '../art/elements.js';
import { boardRect, BOARD_H_MIN, BOARD_H_MAX } from '../art/containers.js';
import { unlock, has, checkSecrets } from '../ach.js';
import { tutorialEvent } from './tutorial.js';

let editing = false;
let dock = null, bar = null, dockCard = null;
let lastAllSize = null;
let editStart = null; // 편집을 열 때의 방식(병/보드판)과 칸
// 크기 조절은 '내 방'이 열리면 쓸 수 있음. 그 전엔 잠금 + 힌트
function roomGate(make) {
  if (store.state.room && store.state.room.unlocked) return make();
  const { n, cap } = fillProgress(home.year);
  return h('button', { class: 'locked-row', onclick: () => toast(`지금 병을 가득 채우면 열려요, ${n}/${cap}개`) },
    icon('lock'), h('span', {}, '병을 가득 채우면 열려요'), h('b', {}, `${n}/${cap}`));
}
let clip = null; // {style} | {cut: id}

let bars = {};
export const isEditing = () => editing;

export function enterEdit() {
  if (editing) return;
  if (store.isReadOnlyYear(home.year)) { toast('지난해 공간은 보기만 할 수 있어요'); return; }
  editing = true;
  tutorialEvent('edit');
  { const s0 = store.space(home.year); editStart = { mode: s0.mode, jar: s0.activeJar }; } // 수산시장 도전과제용 (0.9.14)
  syncLayout(); // 지금 놓인 자리를 기준으로 (아무것도 안 바꾸고 취소해도 '저장 안 한 변경' 확인이 뜨지 않게)
  history.begin(home.year);
  home.scene.edit = true; home.scene.selected = null;
  bars = homeBars(home.el); // 편집 창이 아래 버튼 줄 높이에서 시작해 거기로 돌아오게
  document.body.classList.add('editing');
  bar = h('div', { class: 'edit-bar' },
    h('button', { class: 'btn ghost small', onclick: () => cancelEdit() }, '취소'),
    h('div', { class: 'edit-hist' },
      h('button', { class: 'icon-btn', id: 'btnUndo', 'aria-label': '실행 취소', onclick: () => undo() }, icon('undo')),
      h('button', { class: 'icon-btn', id: 'btnRedo', 'aria-label': '다시 실행', onclick: () => redo() }, icon('redo'))),
    // 방 꾸미기와 헷갈리지 않게 무엇을 꾸미는지 이름으로
    h('span', { class: 'edit-label' }, store.space(home.year).mode === 'board' ? '보드판 꾸미기' : '병 꾸미기'),
    h('button', { class: 'btn primary small', onclick: () => saveEdit() }, '저장'));
  const ds = dockSheet(); dock = ds.body; dockCard = ds.card;
  home.el.append(bar, dockCard);
  renderDock();
  updHist();
  dockIn(dockCard, bar, bars);
  armBack();
}
// 편집 중 안드로이드 뒤로가기 = '취소' 버튼 (저장 안 한 변경이 있으면 묻고, 계속 편집을 고르면 다시 걸어 둠)
let backG = null;
function armBack() { backG = backGuard(() => { backG = null; cancelEdit(); }); }

export function beforeChange() {
  if (!editing) return;
  syncLayout();
  history.push();
  updHist();
}
export function afterChange() { updHist(); }

function syncLayout() {
  const sc = home.scene;
  if (sc.mode === 'jar') {
    const snap = sc.layoutSnapshot();
    if (snap) { const jar = sc.jar; jar.layout = { ...jar.layout, ...snap }; }
  }
}

function rebuild() {
  const sc = home.scene;
  sc.mode = null; // 강제로 새로 만들기
  sc.setData(store.space(home.year), store.elementsOf(home.year));
  refreshHome('space');
}

function undo() { syncLayout(); if (history.doUndo()) { rebuild(); renderDock(); } updHist(); if (store.state.stats.undo >= 10) unlock('editor'); }
function redo() { if (history.doRedo()) { rebuild(); renderDock(); } updHist(); }
function updHist() {
  const u = $('#btnUndo'), r = $('#btnRedo');
  if (u) u.disabled = !history.undo.length; if (r) r.disabled = !history.redo.length;
}

export function saveEdit() {
  syncLayout();
  history.commit();
  // 수산시장: 물고기 15마리 이상 든 병을 보드판으로 바꿔 그대로 저장. 그때 마리 수를 문구에 씀
  const sp = store.space(home.year);
  if (editStart && editStart.mode === 'jar' && sp.mode === 'board' && sp.activeJar === editStart.jar && !has('fishmarket')) {
    const nFish = store.elementsOf(home.year).filter(e => e.jarId === sp.activeJar && e.kind === 'fish' && !e.empty).length;
    if (nFish >= 15) { store.state.stats.fishmarket = nFish; unlock('fishmarket'); }
  }
  checkSecrets();
  exit();
  toast('저장했어요');
}
export async function cancelEdit() {
  syncLayout();
  // 직접 바꾼 게 있을 때만 물어봄 (편집을 열자마자 마음들이 자리 잡느라 조금 움직인 건 변경이 아님)
  if (history.undo.length && history.dirty) {
    const ok = await confirmBox('저장하지 않은 변경 사항이 있어요. 편집을 취소할까요?', { ok: '변경 버리기', cancel: '계속 편집', danger: true });
    if (!ok) { if (editing && !backG) armBack(); return; }
  }
  history.cancel();
  exit();
  rebuild();
}
function exit() {
  if (backG) { const g = backG; backG = null; g.release(); }
  editing = false; clip = null;
  home.scene.edit = false; home.scene.selected = null;
  // 카드가 아래 버튼 줄 높이까지 내려간 뒤에 홈 화면으로 (병 칸 크기가 툭 바뀌지 않게)
  dockOut(dockCard, bar, () => { if (!editing) { document.body.classList.remove('editing'); barsBack(home.el); } }, bars);
  bar = dock = dockCard = null;
  refreshHome('space');
}

export function onSelect(id) { if (editing) renderDock(); }

// 변경 하나를 적용 (히스토리에 남김)
function change(fn, { rebuildScene = false } = {}) {
  beforeChange();
  fn();
  if (rebuildScene) rebuild(); else { home.scene.setData(store.space(home.year), store.elementsOf(home.year)); refreshHome('space'); }
  renderDock();
}

function renderDock() {
  if (!dock) return;
  // 위 막대 이름도 지금 칸에 맞춰 (병 ↔ 보드판을 바꾸면 같이)
  const lbl = bar && bar.querySelector('.edit-label'); if (lbl) lbl.textContent = store.space(home.year).mode === 'board' ? '보드판 꾸미기' : '병 꾸미기';
  dock.innerHTML = '';
  const id = home.scene.selected;
  const el = id && store.state.elements[id];
  dock.append(el ? inspector(el) : spacePanel());
}

function row(label, ...ctrl) { return h('div', { class: 'dock-row' }, h('div', { class: 'dock-lbl' }, label), h('div', { class: 'dock-ctrl' }, ctrl)); }

// 맨 앞 '랜덤': 누를 때마다 새로 뽑음 (onPick에 'random'이 감, 부른 쪽이 마음마다 뽑아 넣음, 0.9.13)
function swatches(value, onPick) {
  return h('div', { class: 'palette small' },
    h('button', { class: 'swatch rand', style: { '--c': RANDOM_BG }, 'aria-label': '랜덤', title: '랜덤', onclick: () => onPick(RANDOM_COLOR) }),
    PALETTE.map(p => h('button', { class: 'swatch' + (p.id === value ? ' on' : ''), style: { '--c': p.hex }, 'aria-label': p.name, onclick: () => onPick(p.id) })));
}

function sizeCtrl(value, onSet) {
  const isNum = typeof value === 'number';
  const slider = h('input', { type: 'range', min: 0.6, max: 1.6, step: 0.02, value: isNum ? value : 1, class: 'range', 'aria-label': '사용자 지정 크기' });
  slider.addEventListener('change', () => onSet(+slider.value));
  return h('div', { class: 'stack' },
    segmented([['s', '작게'], ['m', '보통'], ['l', '크게'], ['custom', '직접']], isNum ? 'custom' : value, v => { if (v !== 'custom') onSet(v); else slider.focus(); }),
    h('div', { class: 'slider-row' + (isNum ? '' : ' faint') }, h('span', {}, '직접'), slider));
}

function opacityCtrl(value, onSet) {
  const key = Object.entries(OPACITY).find(([, v]) => Math.abs(v - value) < 0.01)?.[0] || 'custom';
  const slider = h('input', { type: 'range', min: 0.1, max: 1, step: 0.05, value, class: 'range', 'aria-label': '투명도 직접 조절' });
  slider.addEventListener('change', () => onSet(+slider.value));
  return h('div', { class: 'stack' },
    segmented([['weak', '약함'], ['mid', '보통'], ['strong', '강함'], ['custom', '직접']], key, v => { if (v !== 'custom') onSet(OPACITY[v]); }),
    h('div', { class: 'slider-row' }, h('span', {}, '직접'), slider));
}

// ---------- 선택한 요소 ----------
function inspector(el) {
  const sp = store.space(home.year);
  const kinds = kindsFor(sp.mode);
  const shown = displayKind(el.kind, sp.mode);
  const set = patch => change(() => Object.assign(store.state.elements[el.id], patch), { rebuildScene: 'kind' in patch || 'size' in patch });
  const lay = sp.mode === 'board' ? sp.board.layout[el.id] : null;
  const rot = lay ? h('input', { type: 'range', min: -3.14, max: 3.14, step: 0.02, value: lay.a || 0, class: 'range', 'aria-label': '회전' }) : null;
  if (rot) {
    rot.addEventListener('pointerdown', () => beforeChange());
    rot.addEventListener('input', () => { lay.a = +rot.value; });
  }
  const dupN = h('input', { type: 'number', min: 1, max: 30, value: 5, class: 'field num', 'aria-label': '복제 개수' });
  const wrap = h('div', { class: 'dock-inner' },
    h('div', { class: 'dock-head' },
      kindIcon(shown, el.color, 40, null, el.skin),
      h('div', { class: 'dock-title' }, el.empty ? '빈자리' : (el.title || el.body || '').slice(0, 20) || '(제목 없음)'),
      h('button', { class: 'icon-btn', 'aria-label': '선택 해제', onclick: () => { home.scene.select(null); } }, icon('x'))),
    h('div', { class: 'dock-actions' },
      act('copy', '꾸밈 복사', () => { clip = { style: styleOf(el) }; toast('꾸밈을 복사했어요'); renderDock(); }),
      act('paste', '붙여넣기', () => paste(el), !clip),
      act('cut', '잘라내기', () => { clip = { cut: el.id }; toast('붙여넣을 병을 선반에서 고른 뒤, 빈 곳에서 붙여넣기를 눌러요'); home.scene.select(null); renderDock(); }, sp.mode !== 'jar'),
      act('dup', '복제', () => duplicate(el, +dupN.value || 1)),
      act('pencil', '내용', () => openEditRecord(el), el.empty),
      act('trash', '삭제', () => { beforeChange(); deleteRecord(el).then(() => { renderDock(); }); })),
    h('div', { class: 'dup-row' }, h('span', { class: 'muted small' }, '복제 개수'), dupN, h('span', { class: 'muted small' }, '개 (꾸밈만 같은 빈자리)')),
    row('모양', h('div', { class: 'kinds' }, kinds.map(k => h('button', { class: 'kind-btn' + (k === shown ? ' on' : ''), onclick: () => set({ kind: k }) }, kindIcon(k, el.color, 30), h('span', {}, KINDS[k].name))))),
    row('색', swatches(el.color, c => set({ color: c === RANDOM_COLOR ? randomColor(el.color) : c }))),
    (() => { const pk = skinPicker(shown, el.skin, el.color, v => set({ skin: v })); return pk ? row('스킨', pk) : null; })(),
    sp.face && !['postit', 'fish'].includes(shown) ? row('표정', segmented(FACE_TYPES, el.faceType || 'auto', v => set({ faceType: v === 'auto' ? undefined : v }))) : null,
    row('크기', roomGate(() => sizeCtrl(el.size, v => set({ size: v })))),
    row('이미지', h('div', { class: 'stack' },
      h('div', { class: 'img-pick' },
        h('button', { class: 'btn small', onclick: () => pickImage({ title: '이 마음에 넣을 이미지' }).then(ids => ids && ids[0] && set({ img: { id: ids[0], op: el.img ? el.img.op : 0.6 } })) }, el.img ? '이미지 바꾸기' : '이미지 넣기'),
        el.img ? h('button', { class: 'btn small ghost', onclick: () => set({ img: null }) }, '빼기') : null),
      el.img ? opacityCtrl(el.img.op, v => set({ img: { ...el.img, op: v } })) : null)),
    rot ? row('회전', rot) : null,
  );
  return wrap;
}
function act(ic, label, fn, disabled) { return h('button', { class: 'act', disabled: !!disabled, onclick: fn }, icon(ic), h('span', {}, label)); }
const styleOf = el => ({ color: el.color, size: el.size, img: el.img ? { ...el.img } : null, kind: el.kind, skin: el.skin });

function paste(target) {
  if (!clip) return;
  if (clip.style) change(() => Object.assign(store.state.elements[target.id], JSON.parse(JSON.stringify(clip.style))), { rebuildScene: true });
}

function duplicate(el, n) {
  n = clamp(Math.round(n), 1, 30);
  change(() => {
    for (let i = 0; i < n; i++) {
      const id = uid();
      store.state.elements[id] = { ...JSON.parse(JSON.stringify(el)), id, title: '', body: '', empty: true, createdAt: Date.now() + i };
    }
  }, { rebuildScene: false });
  unlock('dup');
  toast(`빈자리 ${n}개를 만들었어요. 마음을 담을 때 채울 수 있어요`);
}

// ---------- 칸(병, 보드판) 만들기, 치우기 ----------
const kindWord = k => k === 'board' ? '보드판' : '병';
function addContainer(kind) {
  change(() => {
    const s2 = store.space(home.year);
    // 같은 종류로 마지막에 쓰던 모양을 이어서 (처음이면 메이슨 자, 코르크 보드)
    const like = [...s2.jars].reverse().find(j => j.kind === kind) || { kind, skin: kind === 'board' ? 'cork' : 'mason', board: { w: 1 } };
    const j = newContainer(s2, like);
    selectContainer(s2, j.id);
  }, { rebuildScene: true });
  toast(`새 ${kindWord(kind)}을 놓았어요. 이제 마음이 여기에 담겨요`);
}
// 마음이 하나도 없는 칸만 치움 (실행 취소로 되돌릴 수 있음)
function removeEmpty() {
  const w = kindWord(store.space(home.year).mode);
  change(() => {
    const s2 = store.space(home.year), id = s2.activeJar;
    s2.jars = s2.jars.filter(j => j.id !== id);
    selectContainer(s2, s2.jars[s2.jars.length - 1].id);
    const room = store.state.room; if (room && room.items) room.items = room.items.filter(i => !(i.ref && i.ref.year === home.year && i.ref.jarId === id));
  }, { rebuildScene: true });
  toast(`빈 ${w}을 치웠어요`);
}
// 질감 탐험가: 질감 다섯 가지를 하나씩 모두 눌러 봐야 (몇 번 바꿨는지가 아니라). 앱을 껐다 켜도 이어서 셈
export function trackTexture(v) {
  const st = store.state, seen = st.stats.textures || (st.stats.textures = []);
  if (!seen.includes(v)) { seen.push(v); store.save(); }
  if (Object.keys(TEXTURES).every(t => seen.includes(t))) unlock('textures');
}
// ---------- 공간 꾸미기 (선택 없음) ----------
function spacePanel() {
  const sp = store.space(home.year);
  const setSp = (patch, rebuildScene = true) => change(() => Object.assign(store.space(home.year), patch), { rebuildScene });
  const kinds = kindsFor(sp.mode);
  // 칸마다 따로 꾸밈: '모든 마음 한꺼번에'도 지금 보고 있는 병(보드판)의 마음만
  const els = store.elementsOf(home.year).filter(e => e.jarId === sp.activeJar);
  const word = sp.mode === 'board' ? '보드판' : '병';
  const roomOpen = !!store.state.room.unlocked;
  const boardSkins = Object.entries(BOARD_SKINS).filter(([k, v]) => !v.locked || has(v.locked));
  const jarSkins = Object.entries(JAR_SKINS).filter(([k, v]) => !v.locked || has(v.locked) || sp.jarSkin === k);
  const bgImgCtl = h('div', { class: 'stack' },
    h('div', { class: 'img-pick' },
      h('button', { class: 'btn small', onclick: () => pickImage({ title: '배경 이미지' }).then(ids => ids && ids[0] && setSp({ bgImg: { id: ids[0], op: sp.bgImg ? sp.bgImg.op : OPACITY.weak } }, false)) }, sp.bgImg ? '배경 이미지 바꾸기' : '배경 이미지 넣기'),
      sp.bgImg ? h('button', { class: 'btn small ghost', onclick: () => setSp({ bgImg: null }, false) }, '빼기') : null),
    sp.bgImg ? opacityCtrl(sp.bgImg.op, v => setSp({ bgImg: { ...sp.bgImg, op: v } }, false)) : null);
  const allImg = h('div', { class: 'stack' },
    h('div', { class: 'img-pick wrap' },
      h('button', { class: 'btn small', onclick: () => pickImage({ title: '모든 마음에 같은 이미지', max: 1 }).then(ids => ids && ids[0] && change(() => els.forEach(e => { e.img = { id: ids[0], op: e.img ? e.img.op : 0.6 }; }), { rebuildScene: true })) }, '한 장으로 일괄'),
      h('button', { class: 'btn small', onclick: () => pickImage({ title: '랜덤으로 넣을 이미지 여러 장', max: 30, multi: true }).then(ids => ids && ids.length && change(() => els.forEach(e => { e.img = { id: ids[Math.floor(Math.random() * ids.length)], op: e.img ? e.img.op : 0.6 }; }), { rebuildScene: true })) }, '여러 장 랜덤'),
      h('button', { class: 'btn small ghost', onclick: () => change(() => els.forEach(e => { e.img = null; }), { rebuildScene: true }) }, '모두 빼기')),
    h('p', { class: 'muted small' }, '하나씩 넣으려면 마음을 눌러 선택하세요.'));
  // 직접 크기 막대는 놓은 자리에 그대로 (모든 요소가 같은 숫자 크기면 그 값, 아니면 마지막으로 정한 값)
  const sizes = [...new Set(els.map(e => e.size))];
  const allVal = sizes.length === 1 && typeof sizes[0] === 'number' ? sizes[0] : (lastAllSize ?? 1);
  const custom = h('input', { type: 'range', min: 0.6, max: 1.6, step: 0.02, value: allVal, class: 'range', 'aria-label': '모두 직접 크기' });
  custom.addEventListener('change', () => { lastAllSize = +custom.value; change(() => els.forEach(e => { e.size = +custom.value; }), { rebuildScene: true }); });
  // 세로: 가로로 긴 판까지 짧게 줄일 수 있고(예전 최소의 2/3), 최대도 그만큼 줄임. 판이 줄면 바깥으로 나간 마음은 판 안으로 들여옴
  const boardH = sp.mode === 'board' ? h('input', { type: 'range', min: BOARD_H_MIN, max: BOARD_H_MAX, step: 0.02, value: clamp(sp.board.h || 1, BOARD_H_MIN, BOARD_H_MAX), class: 'range', 'aria-label': '보드판 길이' }) : null;
  const fitIn = (layout, hm, wm) => {
    const r = boardRect(hm, wm), out = {};
    for (const [id, L] of Object.entries(layout || {})) out[id] = { ...L, x: clamp(L.x, r.x + 14, r.x + r.w - 14), y: clamp(L.y, r.y + 18, r.y + r.h - 14) };
    return out;
  };
  if (boardH) boardH.addEventListener('change', () => setSp({ board: { ...sp.board, h: +boardH.value, layout: fitIn(sp.board.layout, +boardH.value, sp.board.w || 1) } }));
  const boardW = sp.mode === 'board' ? h('input', { type: 'range', min: 0.6, max: 2, step: 0.05, value: sp.board.w || 1, class: 'range', 'aria-label': '보드판 너비' }) : null;
  if (boardW) boardW.addEventListener('change', () => setSp({ board: { ...sp.board, w: +boardW.value, layout: fitIn(sp.board.layout, sp.board.h || 1, +boardW.value) } }));
  const pasteHere = clip && clip.cut ? h('div', { class: 'clip-note' }, '잘라 낸 마음이 있어요.',
    h('button', { class: 'btn small primary', onclick: () => change(() => { const e = store.state.elements[clip.cut]; if (e) { const old = sp.jars.find(j => j.id === e.jarId); if (old) { delete old.layout[e.id]; if (old.board) delete old.board.layout[e.id]; } e.jarId = sp.activeJar; } clip = null; }, { rebuildScene: true }) }, sp.mode === 'board' ? '이 보드판에 붙여넣기' : '이 병에 붙여넣기'),
    h('button', { class: 'btn small ghost', onclick: () => { clip = null; renderDock(); } }, '취소')) : null;
  return h('div', { class: 'dock-inner' },
    h('div', { class: 'dock-head' }, h('div', { class: 'dock-title' }, sp.mode === 'board' ? '보드판 꾸미기' : '병 꾸미기'), h('span', { class: 'muted small' }, '마음을 누르면 하나씩 꾸밀 수 있어요')),
    pasteHere,
    // 새 칸 만들기: 지금 칸이 무엇이든 병, 보드판 중 골라서. 치우기: 마음이 남아 있으면 한 번 더 확인하고 다른 칸으로 옮김
    // 새 병/새 보드판은 방이 열린 뒤에 (그 전에는 가득 채우면 열린다는 안내만)
    row('칸', roomGate(() => h('div', { class: 'btn-row' },
      h('button', { class: 'btn small', onclick: () => addContainer('jar') }, '새 병'),
      h('button', { class: 'btn small', onclick: () => addContainer('board') }, '새 보드판'),
      sp.jars.length > 1 && !store.elementsOf(home.year).some(e => e.jarId === sp.activeJar) ? h('button', { class: 'btn small danger', onclick: () => removeEmpty() }, `빈 ${word} 치우기`) : null))),
    // 병과 보드판 사이를 오갈 때는 한 번 물어봄 (병끼리, 보드판끼리는 그냥 바뀜)
    row('방식', segmented([['jar', '유리병'], ['board', '보드판']], sp.mode, v => {
      if (v === sp.mode) return;
      const msg = v === 'board'
        ? ['보드판으로 바꿀까요?', '보드판은 압정으로 꽂는 곳이라 구슬, 사탕, 물고기한테는 조금 낯선 동네예요. 사탕은 봉지 끝을 꽂아서 매달리고, 물고기는... 숨을 참고 버텨 볼 거예요. 영 어색하면 마음을 별이나 포스트잇으로 바꿔 주세요.', '그래도 바꿀래요', '병에 둘래요']
        : ['병으로 바꿀까요?', '보드판에 하나하나 예쁘게 붙여 둔 마음들이 병 속으로 와르르 쏟아져요. 병에서는 다들 제멋대로 굴러다닐 거예요. 붙여 둔 자리는 다시 보드판으로 돌아오면 볼 수 있어요.', '와르르 넣을래요', '보드판에 둘래요'];
      confirmBox(msg[1], { title: msg[0], ok: msg[2], cancel: msg[3] }).then(ok => { if (ok) setSp({ mode: v }); else renderDock(); });
    })),
    sp.mode === 'jar' ? row('병', segmented(jarSkins.map(([k, v]) => [k, v.name]), sp.jarSkin, v => change(() => { const s2 = store.space(home.year); s2.jarSkin = v; const a = s2.jars.find(j => j.id === s2.activeJar); if (a) a.layout = {}; }, { rebuildScene: true })))
      : row('보드판', segmented(boardSkins.map(([k, v]) => [k, v.name]), sp.boardSkin, v => setSp({ boardSkin: v }))),
    // 질감은 내 공간 전체 설정: 방이 열리면 방 꾸미기에서 (여기선 뺌)
    roomOpen ? null : row('질감', segmented(Object.entries(TEXTURES).map(([k, v]) => [k, v.name]), sp.texture, v => { trackTexture(v); setSp({ texture: v }); })),
    row('표정', toggle(sp.face, v => setSp({ face: v }), '표정')),
    // 마음 위 제목을 그냥 글씨로 쓸지, 작은 마스킹테이프 이름표에 쓸지 (공간 전체)
    row('제목 표시', segmented([['plain', '글씨'], ['tape', '마스킹테이프']], sp.label || 'plain', v => setSp({ label: v }))),
    // 바탕색은 앱 설정으로 옮김 (설정 > 배경 색). 편집은 남에게 보여 주는 꾸밈만
    // 배경 이미지는 '내 방'이 생기면서 메뉴에서 뺌 (내 사진은 액자에). 저장된 값은 지우지 않음
    boardH ? row('보드판 크기', roomGate(() => h('div', { class: 'stack' }, h('div', { class: 'slider-row' }, h('span', {}, '세로'), boardH), h('div', { class: 'slider-row' }, h('span', {}, '가로'), boardW)))) : null,
    h('div', { class: 'dock-sub' }, '모든 마음 한꺼번에'),
    row('모양', h('div', { class: 'kinds' }, kinds.map(k => h('button', { class: 'kind-btn', onclick: () => change(() => els.forEach(e => { e.kind = k; }), { rebuildScene: true }) }, kindIcon(k, 'butter', 30), h('span', {}, KINDS[k].name))))),
    row('크기', roomGate(() => h('div', { class: 'stack' }, segmented([['s', '작게'], ['m', '보통'], ['l', '크게']], null, v => change(() => els.forEach(e => { e.size = v; }), { rebuildScene: true })), h('div', { class: 'slider-row' }, h('span', {}, '직접'), custom)))),
    row('색', swatches(null, c => change(() => els.forEach(e => { e.color = c === RANDOM_COLOR ? randomColor() : c; }), { rebuildScene: false }))),
    row('이미지', allImg),
    sp.mode === 'jar' ? h('p', { class: 'muted small pad' }, '유리병 안 마음을 끌어서 원하는 자리에 놓고 저장하면, 그 모양 그대로 기억해요.') : h('p', { class: 'muted small pad' }, '마음을 끌어 옮기고, 두 손가락으로 돌리거나 회전 막대로 기울일 수 있어요.'),
  );
}
