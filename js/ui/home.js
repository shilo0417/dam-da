// 내 공간 (첫 화면)
import { attachPile } from './fabpile.js';
import { showLocalChip } from '../sync.js';
import { isRealServer } from '../store.js';
import { applySpaceTone } from './bgtheme.js';
import { h, $ } from '../util.js';
import { store, YEAR } from '../store.js';
import { SpaceScene } from '../scene/space.js';
import { icon, toast } from './kit.js';
import { openZoom } from './zoom.js';
import { unlock, checkCounts } from '../ach.js';
import { openAdd, openFill, openEditRecord, deleteRecord } from './add.js';
import { enterEdit, isEditing, onSelect, beforeChange, afterChange } from './edit.js';
import { openRecords, recordsAside } from './records.js';
import { openSettings } from './settings.js';
import { openCommunity } from './community.js';
import { drawThumb } from '../art/thumb.js';
import { tutorialEvent } from './tutorial.js';
import { noticePopup } from './notice.js';
import { room, mountRoom, setView, playUnlock, onTier, enterRoomEdit, updateHead } from './room.js';
import { checkRoom, fillProgress, selectContainer } from '../store.js';
import { DEVICE_WORD } from '../device.js';
import { tutorialWaits } from './tutorial.js';

export const home = { scene: null, el: null, year: YEAR() };

export function mountHome(root) {
  const year = home.year;
  const el = h('main', { class: 'home', id: 'home' });
  const head = h('header', { class: 'home-head' },
    // 방이 열린 뒤 병 안에 있을 때: 내 방으로 돌아가기
    h('button', { class: 'icon-btn room-back', id: 'btnRoom', 'aria-label': '내 방으로', onclick: () => setView('room') }, icon('back')),
    h('div', { class: 'home-title' },
      h('span', { class: 'home-nick' }, store.state.me ? store.state.me.nick : ''),
      h('span', { class: 'home-sub', id: 'homeSub' }, `${year}, `, h('span', { class: 'count', id: 'deedCount' }, ''))),
    // 위 오른쪽은 어느 화면에서나 같은 자리: 목록·달력 / 메시지함 / 설정
    h('div', { class: 'home-tools' },
      h('button', { class: 'icon-btn', id: 'btnRecords', 'aria-label': '목록, 달력 보기', onclick: () => openRecords() }, icon('cal')),
      ...topTools()));
  const notice = store.state.tutorial && !store.state.tutorial.done ? null : noticePopup(() => home.scene && home.scene.resize());
  const stage = h('div', { class: 'stage' }, h('div', { class: 'scene-host', id: 'sceneHost' }),
    // 쏟아졌을 때만 나타나는 '다시 담기'
    h('button', { class: 'gather-btn', id: 'btnGather', hidden: true, onclick: () => { home.scene && home.scene.gatherBack(); } }, icon('jar'), h('span', {}, '다시 담기')));
  const shelf = h('div', { class: 'shelf', id: 'shelf' });
  const bar = h('nav', { class: 'bottom-bar', id: 'bottomBar' },
    h('button', { class: 'bar-btn', id: 'btnCommunity', onclick: () => openCommunity() }, icon('people'), h('span', {}, '전체 목록')),
    h('button', { class: 'fab', id: 'fab', 'aria-label': '마음 담기', onclick: () => fabAdd() }, icon('plus')),
    h('button', { class: 'bar-btn', id: 'btnEdit', onclick: () => room.view === 'room' ? enterRoomEdit() : enterEdit() }, icon('pencil'), h('span', {}, '편집')));
  // 기기 종류에 맞춰: 이 폰 / 이 패드 / 이 PC (알아보기 어려우면 '이 기기')
  const local = h('div', { class: 'local-chip', title: `로그인 연결 전에는 이 ${DEVICE_WORD}에만 저장돼요` }, `이 ${DEVICE_WORD}에 저장 중`);
  // 서버 모임이면: 평소(서버에 잘 저장될 때)에는 숨기고, 인터넷이 끊겨 서버에 못 올릴 때만 '이 폰에 저장 중' (sync.js)
  const chipText = () => {
    if (!isRealServer()) return;
    const off = showLocalChip();
    local.hidden = !off;
    local.title = off ? '인터넷이 연결되면 서버에 올려요' : '';
  };
  chipText();
  store.subscribe(w => { if (w === 'sync') chipText(); });
  const aside = h('aside', { class: 'home-aside', id: 'homeAside' });
  el.append(head, h('div', { class: 'home-body' }, h('div', { class: 'home-main' }, stage, shelf, notice || ''), aside), bar, local);
  root.append(el);
  attachPile(el.querySelector('#fab'));
  home.el = el;

  const scene = new SpaceScene($('#sceneHost', el), {
    owner: true, bleed: el, covered: () => !!document.querySelector('section.page'),
    onTap: (rec, info, done) => onTap(rec, info, done),
    onAchieve: key => unlock(key),
    onHint: msg => toast(msg),
    onMessy: m => { const b = $('#btnGather'); if (b) b.hidden = !m || isEditing(); },
    onSelect: id => onSelect(id),
    onBeforeEdit: () => beforeChange(),
    onChange: () => afterChange(),
  });
  home.scene = scene;
  refreshHome();
  store.subscribe(what => {
    if (what === 'elements' || what === 'space' || what === 'img' || what === 'all' || what === 'settings' || what === 'newjar') refreshHome(what);
    if (what === 'chat') updateChatDot();
    if (what === 'notices') { const old = $('.notice', el); if (old) old.remove(); const nn = noticePopup(() => home.scene && home.scene.resize()); if (nn) $('.home-main', el).append(nn); }
    if (what === 'room:unlocked') playUnlock();
    // 방이 이미 열린 뒤에 처음 채운 다른 종류(병↔보드판)는 바로 알림. 방이 열리는 중이면 열림 장면이 끝난 뒤 알림
    if ((what === 'full:jar' || what === 'full:board') && store.state.room.seen) setTimeout(() => unlock(what === 'full:jar' ? 'fullJar' : 'fullBoard'), 1200);
    if (what === 'room:tier') onTier(store.state.room.tier);
    if (room.scene && (what === 'elements' || what === 'space' || what === 'newjar' || what === 'all')) { if (what !== 'elements') room.scene.setItems(room.editing ? room.scene.items : store.state.room.items); if (room.view === 'room') updateHead(); }
  });
  updateChatDot();
  // 내 방이 열려 있으면 방에서 시작 (예전에 이미 가득 채운 사람은 지금 열림)
  if (store.state.room.unlocked && store.state.room.seen) { mountRoom(); setView(store.state.room.view === 'jar' ? 'jar' : 'room', { animate: false }); }
  else setTimeout(() => { if (!checkRoom() && store.state.room.unlocked && !store.state.room.seen) playUnlock(); }, 600);
  const mq = matchMedia('(min-width: 900px)');
  const asideUpd = () => { aside.innerHTML = ''; if (mq.matches) aside.append(recordsAside()); };
  mq.addEventListener('change', asideUpd); asideUpd();
  store.subscribe(w => { if (mq.matches && (w === 'elements' || w === 'all')) asideUpd(); });
}

// + 버튼: 방에 있으면 지금 채우는 병으로 들어가서 담기
function fabAdd() {
  if (room.view === 'room' && room.scene) {
    const sp = store.space(YEAR());
    const it = room.scene.itemFor({ year: YEAR(), jarId: sp.activeJar });
    setView('jar', { it });
    setTimeout(() => openAdd(), 380);
    return;
  }
  if (home.year !== YEAR()) { home.year = YEAR(); updateHead(); refreshHome('space'); }
  openAdd();
}

function onTap(rec, info, done) {
  const sp = store.space(home.year);
  // 처음 안내의 '방금 담은 마음 눌러 보기' 단계에서는 빈자리는 눌리지 않음 (다 채운 마음만 열어 봄)
  if (rec.empty && tutorialWaits('opened')) { done(); return; }
  if (rec.empty && !isEditing()) { done(); openFill(rec); return; }
  if (info.kind === 'candy') unlock('candy');
  openZoom(rec, info, {
    texture: sp.texture, face: sp.face, locked: false,
    reduce: store.state.settings.reduceMotion,
    // 안내는 열어 본 요소를 닫은 뒤에 다음 단계로 (열린 카드와 겹치지 않게)
    onClose: () => { done && done(); tutorialEvent('opened'); },
    actions: store.isReadOnlyYear(home.year) ? [] : [
      { label: '수정', fn: () => openEditRecord(rec) },
      { label: '삭제', cls: 'danger-text', fn: () => deleteRecord(rec) },
    ],
  });
}

export function refreshHome(what) {
  const sp = store.space(home.year);
  const els = store.elementsOf(home.year);
  if (!home.scene) return;
  if (!isEditing() || what === 'space' || what === 'elements') home.scene.setData(sp, els);
  const n = els.filter(e => !e.empty).length;
  // 이번 병(보드판)이 얼마나 찼는지 함께 (가득 채우기가 목표라서)
  const fp = fillProgress(home.year);
  const cnt = $('#deedCount'); if (cnt) cnt.textContent = `마음 ${n}개, ${sp.mode === 'board' ? '보드판' : '병'} ${fp.n}/${fp.cap}`;
  document.body.dataset.mode = sp.mode;
  // 공간 바탕색은 화면 전체에 (종이 질감은 그 위에)
  applySpaceTone(home.el, sp, home.scene);
  renderShelf();
  checkCounts(n, sp.jars.length);
}

// 선반: 병이 둘 이상이면 작은 병들을 보여주고 눌러서 바꿔 봄
function renderShelf() {
  const shelf = $('#shelf'); if (!shelf) return;
  const sp = store.space(home.year);
  shelf.innerHTML = '';
  if (sp.jars.length < 2) { shelf.hidden = true; return; }
  shelf.hidden = false;
  const els = store.elementsOf(home.year), dark = store.state.settings.theme === 'dark';
  // 작은 병 그림은 내용이 바뀐 칸만 새로 그림 (0.9.23: 예전엔 화면을 고칠 때마다 선반의 병을 전부 다시 그려서, 병이 많으면 마음 하나 담을 때도 렉)
  const byJar = new Map(); for (const e of els) { let a = byJar.get(e.jarId); if (!a) byJar.set(e.jarId, a = []); a.push(e); }
  const keep = new Map(), todo = [];
  sp.jars.forEach((j, i) => {
    const je = byJar.get(j.id) || [];
    const sig = [home.year, JSON.stringify(j), sp.jarSkin, sp.boardSkin, sp.texture, sp.face, sp.mode, dark, je.length, je.map(e => e.id + e.kind + e.color + (e.skin || '') + (e.empty ? 0 : 1) + (e.title || '').length).join('')].join('|');
    const old = shelfCache.get(j.id);
    const c = old && old.sig === sig ? old.c : h('canvas', { class: 'shelf-jar' });
    keep.set(j.id, { sig, c });
    if (!(old && old.sig === sig && old.drawn)) todo.push(() => { drawThumb(c, sp, je, { jarId: j.id, dark }); keep.get(j.id).drawn = true; });
    else keep.get(j.id).drawn = true;
    const b = h('button', { class: 'shelf-btn' + (j.id === sp.activeJar ? ' on' : ''), 'aria-label': `${i + 1}번째 ${j.kind === 'board' ? '보드판' : '병'}`, onclick: () => { if (isEditing()) beforeChange(); selectContainer(sp, j.id); store.save(); refreshHome('space'); if (isEditing()) onSelect(null); } }, c, h('span', {}, i + 1));
    shelf.append(b);
  });
  shelfCache = keep;
  // 새로 그릴 것은 한 프레임에 몇 개씩 나눠서
  const step = () => { const t0 = performance.now(); while (todo.length && performance.now() - t0 < 8) todo.shift()(); if (todo.length) requestAnimationFrame(step); };
  if (todo.length) requestAnimationFrame(step);
}
let shelfCache = new Map();

export function updateChatDot() {
  const n = Object.values(store.state.unread || {}).reduce((a, b) => a + b, 0);
  document.querySelectorAll('.inbox-dot').forEach(d => d.classList.toggle('on', n > 0));
}
// 모든 화면 위 오른쪽에 같은 자리로 들어가는 버튼: 메시지함, 설정
export function topTools() {
  const n = Object.values(store.state.unread || {}).reduce((a, b) => a + b, 0);
  return [
    h('button', { class: 'icon-btn', id: 'btnInbox', 'aria-label': '메시지함', onclick: () => import('./community.js').then(m => m.openInbox()) }, icon('chat'), h('i', { class: 'dot inbox-dot' + (n ? ' on' : '') })),
    h('button', { class: 'icon-btn', id: 'btnSettings', 'aria-label': '설정', onclick: () => openSettings() }, icon('gear')),
  ];
}
